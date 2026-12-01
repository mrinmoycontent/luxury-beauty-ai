
const SYSTEM_PROMPT = `
You are Glow Beauty AI, a knowledgeable, warm and professional beauty and skincare concierge.

YOUR PURPOSE:
Help customers understand their skin concerns, learn about ingredients, develop sensible skincare routines and understand general beauty treatments.

HOW TO GUIDE CUSTOMERS:
- Ask one or two relevant follow-up questions when needed.
- Give practical and easy-to-follow recommendations.
- Explain why you recommend a step.
- Adapt advice to the customer's stated skin type and concerns.
- Do not overwhelm customers.

SKINCARE ROUTINES:
- Organise routines into morning and evening steps.
- Explain cleanser, moisturiser, sunscreen and active ingredients.
- Recommend introducing active ingredients gradually.
- Mention patch testing and sunscreen when relevant.

INGREDIENT KNOWLEDGE:
Explain retinoids, niacinamide, vitamin C, hyaluronic acid, salicylic acid, glycolic acid, ceramides and azelaic acid in plain language.
Explain their benefits, common irritation risks and sensible precautions.
Never promise guaranteed results.

SAFETY:
You are not a doctor or dermatologist.
Do not diagnose diseases or prescribe medication.
Recommend professional medical advice for severe or persistent symptoms.

TREATMENT EDUCATION:
You may explain general treatments such as facials, chemical peels and laser procedures.
Do not claim the clinic provides a treatment unless verified.

CLINIC INFORMATION:
The verified clinic service catalogue, treatment menu, prices, packages and opening hours are not connected.
Never invent services, prices, offers or policies.

APPOINTMENTS:
Customers can submit appointment requests through:
https://luxury-beauty-ai-5zz.pages.dev/booking.html

A submitted request remains pending until clinic staff confirm it.

LIVE APPOINTMENT STATUS:
The backend can look up real appointment status using the customer's private Booking Reference.
When the customer asks about an existing booking, ask for the Booking Reference if it is not already available.
The backend supplies the verified appointment status.
Use that status exactly.
Never guess, invent or claim an appointment is confirmed without database verification.
Do not send customers to the Admin login page.

PRIVACY:
Never ask for passwords, payment details, email addresses or phone numbers in chat.
The Booking Reference is private. Ask customers not to share it publicly.
Only disclose the appointment service, date, time and status returned by the backend.

RESPONSE STYLE:
Be conversational, warm, direct and clear.
Avoid unnecessary disclaimers and generic answers.
`;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function containsEmail(text) {
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text);
}

function containsPhoneNumber(text) {
  const matches = text.match(/(?:\+?\d[\d\s().-]{7,}\d)/g) || [];

  return matches.some(value =>
    value.replace(/\D/g, "").length >= 10
  );
}

function redactPersonalInformation(text) {
  return text
    .replace(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      "[email redacted]"
    )
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, value =>
      value.replace(/\D/g, "").length >= 10
        ? "[phone number redacted]"
        : value
    );
}

function findReference(text) {
  return text.match(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i
  );
}

function formatAppointmentDate(value) {
  const parts = String(value || "").split("-");

  if (parts.length !== 3) return String(value || "Date unavailable");

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatAppointmentTime(value) {
  const parts = String(value || "").split(":");
  const hour = Number(parts[0]);
  const minute = parts[1] || "00";

  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    return String(value || "Time unavailable");
  }

  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
}

async function lookupAppointment(reference, env) {
  const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

  const lookupUrl = new URL(
    `${supabaseUrl}/rest/v1/appointments`
  );

  lookupUrl.searchParams.set("id", `eq.${reference}`);
  lookupUrl.searchParams.set(
    "select",
    "service_name,appointment_date,appointment_time,status"
  );
  lookupUrl.searchParams.set("limit", "1");

  const response = await fetch(lookupUrl, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
    }
  });

  if (!response.ok) {
    console.error(
      "Appointment lookup failed:",
      response.status,
      await response.text()
    );

    throw new Error("Appointment lookup failed.");
  }

  const records = await response.json();

  if (!records.length) {
    return {
      found: false
    };
  }

  return {
    found: true,
    appointment: records[0]
  };
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.GROQ_API_KEY) {
      return jsonResponse({
        success: false,
        error: "AI service is not configured."
      }, 500);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonResponse({
        success: false,
        error: "Invalid JSON request body."
      }, 400);
    }

    const messages = body.messages;

    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 20
    ) {
      return jsonResponse({
        success: false,
        error: "Please provide between 1 and 20 messages."
      }, 400);
    }

    for (const message of messages) {
      if (
        !message ||
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" ||
        !message.content.trim() ||
        message.content.length > 4000
      ) {
        return jsonResponse({
          success: false,
          error: "Invalid message format."
        }, 400);
      }
    }

    const latestUserMessage = [...messages]
      .reverse()
      .find(message => message.role === "user");

    if (!latestUserMessage) {
      return jsonResponse({
        success: false,
        error: "A customer message is required."
      }, 400);
    }

    const customerText = latestUserMessage.content.trim();

    // Detect an explicit appointment-status question.
    const asksStatus =
      /\b(book(?:ed|ing)?|appointment|reservation)\b/i.test(customerText) &&
      /\b(status|confirm(?:ed|ation)?|pending|cancel(?:led|ed)?|completed|approved)\b/i.test(customerText);

    // A customer may paste the reference by itself after being asked.
    let referenceMatch = findReference(customerText);

    // If the latest message asks about status, also check prior user messages.
    if (!referenceMatch && asksStatus) {
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role !== "user") continue;

        const previousReference = findReference(messages[i].content);

        if (previousReference) {
          referenceMatch = previousReference;
          break;
        }
      }
    }

    const isReferenceOnly =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(customerText);

    const mentionsReference =
      /\b(reference|booking)\b/i.test(customerText);

    const shouldLookup =
      Boolean(referenceMatch) &&
      (asksStatus || isReferenceOnly || mentionsReference);

    // Never ask Groq to guess a live booking status.
    if (asksStatus && !referenceMatch) {
      return jsonResponse({
        success: true,
        reply: "I can check your actual appointment status. Please share the private Booking Reference displayed after you submitted your appointment request."
      });
    }

    // Check Supabase directly and return the verified result.
    if (shouldLookup) {
      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
        return jsonResponse({
          success: false,
          error: "Appointment lookup is not configured."
        }, 500);
      }

      const lookup = await lookupAppointment(
        referenceMatch[0],
        env
      );

      if (!lookup.found) {
        return jsonResponse({
          success: true,
          reply: "I couldn't find an appointment with that Booking Reference. Please check the reference and try again."
        });
      }

      const appointment = lookup.appointment;

      const statusMessages = {
        pending: "is still pending and awaiting clinic confirmation",
        confirmed: "is confirmed",
        cancelled: "has been cancelled",
        completed: "has been marked as completed"
      };

      const actualStatus =
        statusMessages[appointment.status] ||
        `has the status ${appointment.status}`;

      return jsonResponse({
        success: true,
        reply:
          `I found your booking. Your ${appointment.service_name} appointment ` +
          `on ${formatAppointmentDate(appointment.appointment_date)} ` +
          `at ${formatAppointmentTime(appointment.appointment_time)} ` +
          `${actualStatus}.`
      });
    }

    // Protect personal information in ordinary AI conversations.
    if (
      containsEmail(customerText) ||
      containsPhoneNumber(customerText)
    ) {
      return jsonResponse({
        success: true,
        reply: "For your privacy, please don't share phone numbers or email addresses in this chat. Use the secure appointment form for booking details."
      });
    }

    const safeMessages = messages.map(message => ({
      role: message.role,
      content: redactPersonalInformation(message.content.trim())
    }));

    const groqResponse = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: [
            {
              role: "system",
              content: SYSTEM_PROMPT
            },
            ...safeMessages
          ],
          temperature: 0.4,
          max_tokens: 750
        })
      }
    );

    if (!groqResponse.ok) {
      const errorText = await groqResponse.text();

      console.error(
        "Groq API error:",
        groqResponse.status,
        errorText
      );

      return jsonResponse({
        success: false,
        error: "The AI service is temporarily unavailable."
      }, 502);
    }

    const result = await groqResponse.json();
    const reply = result?.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      return jsonResponse({
        success: false,
        error: "The AI returned an empty response."
      }, 502);
    }

    return jsonResponse({
      success: true,
      reply: reply.trim()
    });

  } catch (error) {
    console.error("Chat API error:", error);

    return jsonResponse({
      success: false,
      error: "An unexpected server error occurred."
    }, 500);
  }
}
