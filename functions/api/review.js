
const ALLOWED_ORIGIN = "https://luxury-beauty-ai-5zz.pages.dev";

const MAX_BODY_SIZE = 4 * 1024;
const MAX_REQUESTS = 5;
const WINDOW_SECONDS = 600;

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Vary": "Origin",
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

  const key = `review:${ipHash}:${windowId}`;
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

async function readLimitedJson(request) {
  const contentLength = Number(
    request.headers.get("Content-Length") || 0
  );

  if (contentLength > MAX_BODY_SIZE) {
    throw new Error("BODY_TOO_LARGE");
  }

  if (!request.body) {
    throw new Error("INVALID_BODY");
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalSize = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalSize += value.byteLength;

      if (totalSize > MAX_BODY_SIZE) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalSize);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("INVALID_BODY");
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const origin = request.headers.get("Origin");

    if (!origin || origin !== ALLOWED_ORIGIN) {
      return jsonResponse({
        success: false,
        error: "Request not allowed."
      }, 403);
    }

    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return jsonResponse({
        success: false,
        error: "Review service is not configured."
      }, 500);
    }

    const contentType = request.headers.get("Content-Type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return jsonResponse({
        success: false,
        error: "JSON content type is required."
      }, 415);
    }

    const rateLimit = await checkRateLimit(request, env);

    if (!rateLimit.allowed) {
      return jsonResponse({
        success: false,
        error: rateLimit.status === 429
          ? "Too many review submissions. Please try again later."
          : "Review service is temporarily unavailable."
      }, rateLimit.status, rateLimit.retryAfter
        ? { "Retry-After": String(rateLimit.retryAfter) }
        : {});
    }

    let body;

    try {
      body = await readLimitedJson(request);
    } catch (error) {
      if (error.message === "BODY_TOO_LARGE") {
        return jsonResponse({
          success: false,
          error: "Request is too large."
        }, 413);
      }

      return jsonResponse({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const rating = body.rating;

    if (
      typeof rating !== "number" ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return jsonResponse({
        success: false,
        error: "Please select a rating from 1 to 5."
      }, 400);
    }

    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

    const response = await fetch(
      `${supabaseUrl}/rest/v1/chat_reviews`,
      {
        method: "POST",
        headers: {
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({ rating })
      }
    );

    if (!response.ok) {
      console.error(
        "Review save failed:",
        response.status
      );

      return jsonResponse({
        success: false,
        error: "Unable to save your review. Please try again."
      }, 502);
    }

    return jsonResponse({
      success: true,
      message: "Thank you for rating Glow Beauty AI!"
    });

  } catch (error) {
    console.error("Review API error:", error.message);

    return jsonResponse({
      success: false,
      error: "An unexpected error occurred."
    }, 500);
  }
}
