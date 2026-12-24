
const ALLOWED_ORIGINS = new Set([
  "https://luxury-beauty-ai-5zz.pages.dev"
]);

const MAX_BODY_SIZE = 16 * 1024;
const RATE_LIMIT = 10;
const RATE_WINDOW_SECONDS = 600;

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "Access-Control-Allow-Origin": "https://luxury-beauty-ai-5zz.pages.dev",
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
    now / (RATE_WINDOW_SECONDS * 1000)
  );

  const key = `book:${ipHash}:${windowId}`;
  const current = Number(await env.RATE_LIMIT.get(key) || 0);

  if (current >= RATE_LIMIT) {
    const retryAfter = Math.max(
      1,
      RATE_WINDOW_SECONDS -
      Math.floor((now / 1000) % RATE_WINDOW_SECONDS)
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
    { expirationTtl: RATE_WINDOW_SECONDS + 60 }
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
    offset += chunk.byteLength;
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

    if (!origin || !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse({
        success: false,
        message: "Request not allowed."
      }, 403);
    }

    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return jsonResponse({
        success: false,
        message: "Booking service is not configured."
      }, 500);
    }

    const contentType = request.headers.get("Content-Type") || "";

    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return jsonResponse({
        success: false,
        message: "JSON content type is required."
      }, 415);
    }

    const rateLimit = await checkRateLimit(request, env);

    if (!rateLimit.allowed) {
      return jsonResponse({
        success: false,
        message: rateLimit.status === 429
          ? "Too many booking requests. Please wait before trying again."
          : "Booking service is temporarily unavailable."
      }, rateLimit.status, rateLimit.retryAfter
        ? { "Retry-After": String(rateLimit.retryAfter) }
        : {});
    }

    let data;

    try {
      data = await readLimitedJson(request);
    } catch (error) {
      if (error.message === "BODY_TOO_LARGE") {
        return jsonResponse({
          success: false,
          message: "Request is too large."
        }, 413);
      }

      return jsonResponse({
        success: false,
        message: "Invalid request."
      }, 400);
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return jsonResponse({
        success: false,
        message: "Invalid booking details."
      }, 400);
    }

    if (String(data.website || "").trim()) {
      return jsonResponse({
        success: false,
        message: "Invalid request."
      }, 400);
    }

    const fullName = String(data.full_name || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    const phone = String(data.phone || "").trim();
    const service = String(data.service_name || "").trim();
    const appointmentDate = String(data.appointment_date || "").trim();
    const appointmentTime = String(data.appointment_time || "").trim();
    const notes = String(data.notes || "").trim();

    if (
      !fullName ||
      fullName.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      !/^[+0-9()\-\s]{7,20}$/.test(phone) ||
      !service ||
      service.length > 150 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(appointmentTime) ||
      notes.length > 1000
    ) {
      return jsonResponse({
        success: false,
        message: "Please provide valid booking details."
      }, 400);
    }

    const selectedDate = new Date(
      `${appointmentDate}T00:00:00.000Z`
    );

    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate.toISOString().slice(0, 10) !== appointmentDate
    ) {
      return jsonResponse({
        success: false,
        message: "Please select a valid date."
      }, 400);
    }

    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;

    const dbHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json"
    };

    // Find an existing customer by email.
    const customerUrl = new URL(
      `${supabaseUrl}/rest/v1/customers`
    );

    customerUrl.searchParams.set("email", `eq.${email}`);
    customerUrl.searchParams.set("select", "id");
    customerUrl.searchParams.set("limit", "1");

    const customerSearch = await fetch(customerUrl, {
      headers: dbHeaders
    });

    if (!customerSearch.ok) {
      throw new Error("Customer lookup failed.");
    }

    const existingCustomers = await customerSearch.json();
    let customerId;

    if (existingCustomers.length) {
      customerId = existingCustomers[0].id;

      const customerUpdate = await fetch(
        `${supabaseUrl}/rest/v1/customers?id=eq.${encodeURIComponent(customerId)}`,
        {
          method: "PATCH",
          headers: dbHeaders,
          body: JSON.stringify({
            full_name: fullName,
            phone
          })
        }
      );

      if (!customerUpdate.ok) {
        throw new Error("Customer update failed.");
      }
    } else {
      const customerCreate = await fetch(
        `${supabaseUrl}/rest/v1/customers`,
        {
          method: "POST",
          headers: {
            ...dbHeaders,
            Prefer: "return=representation"
          },
          body: JSON.stringify({
            full_name: fullName,
            email,
            phone
          })
        }
      );

      if (!customerCreate.ok) {
        throw new Error("Customer creation failed.");
      }

      const created = await customerCreate.json();

      if (!created.length || !created[0].id) {
        throw new Error("Customer record was not returned.");
      }

      customerId = created[0].id;
    }

    // Atomically check availability and create the appointment.
    const bookingResponse = await fetch(
      `${supabaseUrl}/rest/v1/rpc/create_booking_if_available`,
      {
        method: "POST",
        headers: dbHeaders,
        body: JSON.stringify({
          p_customer_id: customerId,
          p_service_name: service,
          p_appointment_date: appointmentDate,
          p_appointment_time: `${appointmentTime}:00`,
          p_notes: notes || null
        })
      }
    );

    let bookingResult;

    try {
      bookingResult = await bookingResponse.json();
    } catch {
      throw new Error("Booking service returned an invalid response.");
    }

    if (!bookingResponse.ok) {
      console.error(
        "Booking RPC failed:",
        bookingResponse.status
      );

      return jsonResponse({
        success: false,
        message: bookingResponse.status === 409
          ? "That slot is no longer available. Please select another time."
          : "The booking could not be processed. Please try again."
      }, bookingResponse.status === 409 ? 409 : 500);
    }

    if (!bookingResult || bookingResult.success !== true) {
      return jsonResponse({
        success: false,
        message: bookingResult?.message ||
          "That slot is no longer available. Please select another time."
      }, 409);
    }

    // Use the exact appointment ID returned by the RPC.
    // Do not guess the newest appointment using a customer/date query.
    const bookingReference =
      bookingResult.appointment_id ||
      bookingResult.booking_reference ||
      bookingResult.id ||
      null;

    return jsonResponse({
      success: true,
      message: "Your appointment request has been received.",
      booking_reference: bookingReference
    }, 201);

  } catch (error) {
    console.error("Booking API error:", error.message);

    return jsonResponse({
      success: false,
      message: "We could not submit your appointment request. Please try again later."
    }, 500);
  }
}
