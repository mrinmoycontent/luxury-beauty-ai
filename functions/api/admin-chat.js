
const ADMIN_USER_ID = "f28c8ccc-6aeb-46db-b388-a1238030544d";
const ALLOWED_ORIGIN = "https://luxury-beauty-ai-5zz.pages.dev";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function getDateInTimeZone(timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(dateString, amount) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function getMonday(dateString) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  const day = date.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  return addDays(dateString, -daysSinceMonday);
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-");
  const date = new Date(Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day)
  ));

  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
}

function formatTime(value) {
  if (!value) return "Time unavailable";

  const [hourValue, minute] = String(value).split(":");
  const hour = Number(hourValue);

  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    return String(value);
  }

  return `${hour % 12 || 12}:${minute || "00"} ${hour >= 12 ? "PM" : "AM"}`;
}

async function verifyAdmin(request, env) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      message: "Please sign in to use Glow Business AI."
    };
  }

  const token = authorization.slice(7);
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

  const response = await fetch(`${baseUrl}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    return {
      ok: false,
      status: 401,
      message: "Your session has expired. Please sign in again."
    };
  }

  const user = await response.json();

  if (user.id !== ADMIN_USER_ID) {
    return {
      ok: false,
      status: 403,
      message: "Glow Business AI is available only to the administrator."
    };
  }

  return { ok: true };
}

async function fetchAppointments(env, startDate, endDate, statusFilter) {
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
  const url = new URL(`${baseUrl}/rest/v1/appointments`);

  url.searchParams.set(
    "select",
    "id,customer_id,service_name,appointment_date,appointment_time,status"
  );

  url.searchParams.append("appointment_date", `gte.${startDate}`);
  url.searchParams.append("appointment_date", `lte.${endDate}`);

  url.searchParams.set(
    "order",
    "appointment_date.asc,appointment_time.asc"
  );

  url.searchParams.set("limit", "500");

  if (statusFilter) {
    if (Array.isArray(statusFilter)) {
      url.searchParams.set(
        "status",
        `in.(${statusFilter.join(",")})`
      );
    } else {
      url.searchParams.set("status", `eq.${statusFilter}`);
    }
  }

  const response = await fetch(url, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
    }
  });

  if (!response.ok) {
    console.error(
      "Appointment query failed:",
      response.status,
      await response.text()
    );

    throw new Error("Unable to retrieve appointment records.");
  }

  const appointments = await response.json();

  // Retrieve names only. Email addresses and phone numbers are not needed.
  const customerIds = [
    ...new Set(
      appointments
        .map(item => item.customer_id)
        .filter(Boolean)
    )
  ];

  let customerNames = {};

  if (customerIds.length) {
    const customerUrl = new URL(
      `${baseUrl}/rest/v1/customers`
    );

    customerUrl.searchParams.set("select", "id,full_name");
    customerUrl.searchParams.set(
      "id",
      `in.(${customerIds.join(",")})`
    );

    const customerResponse = await fetch(customerUrl, {
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
      }
    });

    if (customerResponse.ok) {
      const customers = await customerResponse.json();

      customerNames = Object.fromEntries(
        customers.map(customer => [
          customer.id,
          customer.full_name || "Customer"
        ])
      );
    } else {
      console.error(
        "Customer name lookup failed:",
        await customerResponse.text()
      );
    }
  }

  return appointments.map(item => ({
    ...item,
    customer_name: customerNames[item.customer_id] || "Customer"
  }));
}

function formatAppointmentList(records) {
  if (!records.length) {
    return "No matching appointments were found.";
  }

  const lines = records.slice(0, 25).map((item, index) => {
    return `${index + 1}. ${item.customer_name} — ${item.service_name} — ${formatDate(item.appointment_date)} at ${formatTime(item.appointment_time)} — ${item.status}`;
  });

  if (records.length > 25) {
    lines.push(
      `Showing 25 of ${records.length} matching appointments.`
    );
  }

  return lines.join("\n");
}

async function answerAppointmentQuestion(message, timeZone, env) {
  const text = message.toLowerCase();
  const today = getDateInTimeZone(timeZone);
  const tomorrow = addDays(today, 1);

  const asksCancelled =
    /\b(cancelled|canceled|cancellation)\b/.test(text);

  const asksPending = /\bpending\b/.test(text);
  const asksConfirmed = /\bconfirmed\b/.test(text);

  const asksThisWeek =
    /\b(this week|this week's|this weeks|weekly)\b/.test(text);

  const asksTomorrow = /\b(tomorrow|coming tomorrow)\b/.test(text);
  const asksToday = /\b(today|today's|todays)\b/.test(text);

  // Cancelled appointments from Monday through today.
  if (asksCancelled && asksThisWeek) {
    const weekStart = getMonday(today);

    const records = await fetchAppointments(
      env,
      weekStart,
      today,
      "cancelled"
    );

    return {
      reply:
        `Cancelled appointments this week (${formatDate(weekStart)} through ${formatDate(today)}): ${records.length}\n\n` +
        formatAppointmentList(records)
    };
  }

  // Pending appointments scheduled for today.
  if (asksPending && asksToday) {
    const records = await fetchAppointments(
      env,
      today,
      today,
      "pending"
    );

    return {
      reply:
        `There are ${records.length} pending appointment request(s) scheduled for today, ${formatDate(today)}.\n\n` +
        formatAppointmentList(records)
    };
  }

  // Confirmed appointments scheduled for today.
  if (asksConfirmed && asksToday) {
    const records = await fetchAppointments(
      env,
      today,
      today,
      "confirmed"
    );

    return {
      reply:
        `Confirmed appointments for today, ${formatDate(today)}: ${records.length}\n\n` +
        formatAppointmentList(records)
    };
  }

  // Tomorrow's upcoming appointments: pending and confirmed only.
  if (asksTomorrow) {
    const records = await fetchAppointments(
      env,
      tomorrow,
      tomorrow,
      ["pending", "confirmed"]
    );

    const pendingCount = records.filter(
      item => item.status === "pending"
    ).length;

    const confirmedCount = records.filter(
      item => item.status === "confirmed"
    ).length;

    return {
      reply:
        `Upcoming appointments for tomorrow, ${formatDate(tomorrow)}: ${records.length}\n` +
        `Pending: ${pendingCount} | Confirmed: ${confirmedCount}\n\n` +
        formatAppointmentList(records)
    };
  }

  // General daily appointment summary.
  if (asksToday && /\b(appointment|appointments|booking|bookings|summary)\b/.test(text)) {
    const records = await fetchAppointments(
      env,
      today,
      today,
      null
    );

    const pendingCount = records.filter(
      item => item.status === "pending"
    ).length;

    const confirmedCount = records.filter(
      item => item.status === "confirmed"
    ).length;

    const cancelledCount = records.filter(
      item => item.status === "cancelled"
    ).length;

    const completedCount = records.filter(
      item => item.status === "completed"
    ).length;

    return {
      reply:
        `Today's appointment summary — ${formatDate(today)}\n\n` +
        `Total appointments: ${records.length}\n` +
        `Pending: ${pendingCount}\n` +
        `Confirmed: ${confirmedCount}\n` +
        `Cancelled: ${cancelledCount}\n` +
        `Completed: ${completedCount}\n\n` +
        formatAppointmentList(records)
    };
  }

  return {
    reply:
      "I can help you review live appointment information. Try asking:\n\n" +
      "• How many appointments are pending today?\n" +
      "• Show today's confirmed appointments.\n" +
      "• Which appointments were cancelled this week?\n" +
      "• What appointments are coming tomorrow?\n" +
      "• Give me today's appointment summary."
  };
}

export async function onRequestPost({ request, env }) {
  try {
    const origin = request.headers.get("Origin");

    if (origin && origin !== ALLOWED_ORIGIN) {
      return jsonResponse({
        success: false,
        error: "Request not allowed."
      }, 403);
    }

    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return jsonResponse({
        success: false,
        error: "Database service is not configured."
      }, 500);
    }

    const authorization = await verifyAdmin(request, env);

    if (!authorization.ok) {
      return jsonResponse({
        success: false,
        error: authorization.message
      }, authorization.status);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonResponse({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const message = String(body.message || "").trim();

    if (!message || message.length > 1500) {
      return jsonResponse({
        success: false,
        error: "Please enter a question of up to 1,500 characters."
      }, 400);
    }

    const requestedTimeZone = String(body.timeZone || "Asia/Kolkata");

    const timeZone = isValidTimeZone(requestedTimeZone)
      ? requestedTimeZone
      : "Asia/Kolkata";

    const result = await answerAppointmentQuestion(
      message,
      timeZone,
      env
    );

    return jsonResponse({
      success: true,
      reply: result.reply
    });

  } catch (error) {
    console.error("Glow Business AI error:", error);

    return jsonResponse({
      success: false,
      error: error.message || "Glow Business AI could not process your request."
    }, 500);
  }
}
