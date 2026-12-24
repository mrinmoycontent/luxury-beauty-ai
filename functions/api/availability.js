
const MAX_REQUESTS = 60;
const WINDOW_SECONDS = 60;

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...extraHeaders
    }
  });
}

async function checkRateLimit(request, env) {
  if (!env.RATE_LIMIT) {
    console.error("RATE_LIMIT KV binding is missing.");
    return { allowed: false, status: 503 };
  }

  const ip = request.headers.get("CF-Connecting-IP");

  if (!ip) {
    return { allowed: false, status: 403 };
  }

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ip)
  );

  const ipHash = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const now = Date.now();
  const windowId = Math.floor(
    now / (WINDOW_SECONDS * 1000)
  );

  const key = `availability:${ipHash}:${windowId}`;
  const current = Number(await env.RATE_LIMIT.get(key) || 0);

  if (current >= MAX_REQUESTS) {
    const retryAfter = Math.max(
      1,
      WINDOW_SECONDS - Math.floor((now / 1000) % WINDOW_SECONDS)
    );

    return {
      allowed: false,
      status: 429,
      retryAfter
    };
  }

  await env.RATE_LIMIT.put(
    key,
    String(current + 1),
    { expirationTtl: WINDOW_SECONDS + 60 }
  );

  return { allowed: true };
}

function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

export async function onRequestGet({ request, env }) {
  try {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return jsonResponse({
        error: "Availability service is not configured."
      }, 500);
    }

    const rateLimit = await checkRateLimit(request, env);

    if (!rateLimit.allowed) {
      return jsonResponse({
        error: rateLimit.status === 429
          ? "Too many availability requests. Please wait and try again."
          : "Availability service is temporarily unavailable."
      }, rateLimit.status, rateLimit.retryAfter
        ? { "Retry-After": String(rateLimit.retryAfter) }
        : {});
    }

    const url = new URL(request.url);
    const date = url.searchParams.get("date");

    if (!date || !isValidDate(date)) {
      return jsonResponse({
        error: "A valid date in YYYY-MM-DD format is required."
      }, 400);
    }

    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;

    const response = await fetch(
      `${supabaseUrl}/rest/v1/rpc/get_available_slots`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        },
        body: JSON.stringify({
          p_date: date
        })
      }
    );

    if (!response.ok) {
      // Keep internal Supabase error details out of public responses.
      console.error(
        "Availability RPC failed:",
        response.status
      );

      return jsonResponse({
        error: "Unable to retrieve appointment availability. Please try again."
      }, 502);
    }

    let slots;

    try {
      slots = await response.json();
    } catch {
      return jsonResponse({
        error: "Availability service returned an invalid response."
      }, 502);
    }

    if (!Array.isArray(slots)) {
      console.error("Availability RPC returned unexpected data.");

      return jsonResponse({
        error: "Availability service returned an invalid response."
      }, 502);
    }

    return jsonResponse({
      date,
      slots
    });

  } catch (error) {
    console.error("Availability API error:", error.message);

    return jsonResponse({
      error: "Availability service is temporarily unavailable."
    }, 500);
  }
}
