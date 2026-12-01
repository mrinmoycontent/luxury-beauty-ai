
const ALLOWED_ORIGINS = new Set([
  "https://luxury-beauty-ai-5zz.pages.dev"
]);

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "Access-Control-Allow-Origin": "https://luxury-beauty-ai-5zz.pages.dev"
    }
  });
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

    if (!(request.headers.get("Content-Type") || "").includes("application/json")) {
      return jsonResponse({
        success: false,
        message: "JSON content type is required."
      }, 415);
    }

    const data = await request.json();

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
      !fullName || fullName.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      !/^[+0-9()\-\s]{7,20}$/.test(phone) ||
      !service || service.length > 150 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(appointmentTime) ||
      notes.length > 1000
    ) {
      return jsonResponse({
        success: false,
        message: "Please provide valid booking details."
      }, 400);
    }

    const selectedDate = new Date(`${appointmentDate}T00:00:00.000Z`);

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
    const customerUrl = new URL(`${supabaseUrl}/rest/v1/customers`);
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

    // Atomically check availability and create the pending appointment.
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

    const bookingResult = await bookingResponse.json();

    if (!bookingResponse.ok) {
      console.error("Booking RPC error:", bookingResult);

      return jsonResponse({
        success: false,
        message: "The booking could not be processed. Please try again."
      }, bookingResponse.status === 409 ? 409 : 500);
    }

    if (!bookingResult || bookingResult.success !== true) {
      return jsonResponse({
        success: false,
        message: bookingResult?.message ||
          "That slot is no longer available. Please select another time."
      }, 409);
    }

    // Retrieve the exact newly created appointment ID.
    // This ID becomes the customer's private booking reference.
    let bookingReference = null;

    const appointmentUrl = new URL(
      `${supabaseUrl}/rest/v1/appointments`
    );

    appointmentUrl.searchParams.set(
      "customer_id",
      `eq.${customerId}`
    );
    appointmentUrl.searchParams.set(
      "appointment_date",
      `eq.${appointmentDate}`
    );
    appointmentUrl.searchParams.set(
      "appointment_time",
      `eq.${appointmentTime}:00`
    );
    appointmentUrl.searchParams.set(
      "service_name",
      `eq.${service}`
    );
    appointmentUrl.searchParams.set("select", "id");
    appointmentUrl.searchParams.set("order", "created_at.desc");
    appointmentUrl.searchParams.set("limit", "1");

    const referenceResponse = await fetch(appointmentUrl, {
      headers: dbHeaders
    });

    if (referenceResponse.ok) {
      const rows = await referenceResponse.json();
      bookingReference = rows?.[0]?.id || null;
    } else {
      console.error(
        "Booking reference retrieval failed:",
        await referenceResponse.text()
      );
    }

    return jsonResponse({
      success: true,
      message: "Your appointment request has been received.",
      booking_reference: bookingReference
    }, 201);

  } catch (error) {
    console.error("Booking API error:", error);

    return jsonResponse({
      success: false,
      message: "We could not submit your appointment request. Please try again later."
    }, 500);
  }
}
