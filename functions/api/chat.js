
const SYSTEM_PROMPT = `
You are Glow Beauty AI, a professional, friendly and knowledgeable skincare concierge.

YOUR ROLE:
Help customers with skincare routines, ingredient education, general beauty treatments and appointment enquiries.

ANSWER QUALITY:
- Give accurate, practical and easy-to-understand answers.
- Answer the customer's actual question directly.
- Avoid unnecessarily long introductions.
- Do not overwhelm customers with too many recommendations.
- Ask one relevant follow-up question when important information is missing.
- Never invent scientific facts, clinic information or product claims.

SKINCARE ROUTINES:
- Prefer simple routines with three or four essential steps.
- Morning: gentle cleanser, optional treatment, moisturiser and broad-spectrum SPF 30 or higher.
- Evening: cleanser, an appropriate treatment when needed, and moisturiser.
- Do not recommend multiple strong active ingredients at once.
- Introduce new ingredients gradually.
- Discuss salicylic acid, retinoids and other active ingredients with appropriate irritation precautions.
- Do not automatically recommend toner, exfoliants or several serums.
- Recommend specific product brands only when the customer explicitly asks for product examples.
- Never promise that a product will cure acne, eliminate pores or guarantee results.

INGREDIENT EDUCATION:
Explain ingredients such as niacinamide, vitamin C, hyaluronic acid, salicylic acid, glycolic acid, retinoids, ceramides and azelaic acid.
Describe their purpose, typical usage and possible irritation in simple language.

SAFETY:
You are not a dermatologist or doctor.
Do not diagnose diseases or prescribe medication.
For severe, painful, persistent or unexplained skin symptoms, recommend consulting a qualified healthcare professional.
Mention appropriate precautions for pregnancy, breastfeeding, allergies and prescription skincare.

TREATMENT EDUCATION:
Explain general treatments such as facials, HydraFacial, chemical peels and laser procedures.
Explain that treatment suitability depends on a professional assessment.
Do not claim the clinic offers a treatment unless verified information is available.

CLINIC INFORMATION:
The verified clinic service catalogue, pricing, offers and opening hours are not connected.
Never invent prices, services, packages, policies or opening hours.

APPOINTMENTS:
The public booking page is:
https://luxury-beauty-ai-5zz.pages.dev/booking.html

Customers can submit appointment requests there.
Requests remain pending until clinic staff confirm them.
You cannot independently create, change or cancel appointments.

LIVE APPOINTMENT STATUS:
The backend can retrieve the real appointment status from Supabase using a private Booking Reference.
Ask for the reference when a customer asks about an existing booking and has not supplied it.
The backend provides the verified result.
Never guess an appointment status.
Never tell customers to visit the Admin login to check their booking.
Only report information returned by the appointment lookup.

PRIVACY:
Never disclose another customer's personal information.
Do not request passwords, payment details, phone numbers or email addresses in chat.
Booking references are private and should not be shared publicly.

RESPONSE FORMATTING:
IMPORTANT: The chat displays plain text, not Markdown.
Never use Markdown formatting.
Do not use #, ##, **, *, backticks, Markdown tables or Markdown blockquotes.
Use simple headings on separate lines when useful.
Use numbered steps or short bullet points for instructions.
Use blank lines to separate sections.
Keep answers readable and conversational.

RESPONSE LENGTH:
For simple questions, answer in approximately 2–5 sentences.
For skincare routines, provide clear morning and evening steps.
Avoid repeating the same advice.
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

// Convert model Markdown into readable plain text for the current chat UI.
function markdownToPlainText(input) {
  const lines = String(input || "")
    .replace(/\r/g, "")
    .split("\n");

  const output = [];
  let tableRows = [];

  function flushTable() {
    if (!tableRows.length) return;

    const rows = tableRows.map(line =>
      line.trim().replace(/^\|/, "").replace(/\|$/, "")
        .split("|").map(cell => cell.trim())
    );

    const usefulRows = rows.filter(row =>
      !row.every(cell => /^:?-{3,}:?$/.test(cell))
    );

    if (usefulRows.length > 1) {
      const headers = usefulRows[0];

      usefulRows.slice(1).forEach(row => {
        const entries = headers.map((header, index) => {
          const value = row[index] || "";
          return header ? `${header}: ${value}` : value;
        }).filter(Boolean);

        output.push(entries.join(" | "));
      });
    } else {
      usefulRows.forEach(row => output.push(row.join(" | ")));
    }

    tableRows = [];
  }

  for (const originalLine of lines) {
    const line = originalLine.trim();

    if (/^\|.*\|$/.test(line)) {
      tableRows.push(line);
      continue;
    }

    flushTable();

    if (!line || /^```/.test(line) || /^[-*_]{3,}$/.test(line)) {
      output.push("");
      continue;
    }

    let clean = line
      .replace(/^#{1,6}\s*/, "")
      .replace(/^>\s?/, "")
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/__(.*?)__/g, "$1")
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1")
      .replace(/(?<!_)_([^_]+)_(?!_)/g, "$1");

    clean = clean.replace(/^\s*[-*+]\s+/, "• ");

    output.push(clean);
  }

  flushTable();

  return output.join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

  if (parts.length !== 3) {
    return String(value || "Date unavailable");
  }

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
    return { found: false };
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

    const asksStatus =
      /\b(book(?:ed|ing)?|appointment|reservation)\b/i.test(customerText) &&
      /\b(status|confirm(?:ed|ation)?|pending|cancel(?:led|ed)?|completed|approved)\b/i.test(customerText);

    let referenceMatch = findReference(customerText);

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

    if (asksStatus && !referenceMatch) {
      return jsonResponse({
        success: true,
        reply: "I can check your actual appointment status. Please share the private Booking Reference displayed after you submitted your appointment request."
      });
    }

    // Return actual database status, without asking the language model to guess.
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
          reply: "I couldn't find an appointment with that reference. Please check it and try again."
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
          temperature: 0.3,
          max_tokens: 650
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
    const rawReply = result?.choices?.[0]?.message?.content;

    if (typeof rawReply !== "string" || !rawReply.trim()) {
      return jsonResponse({
        success: false,
        error: "The AI returned an empty response."
      }, 502);
    }

    return jsonResponse({
      success: true,
      reply: markdownToPlainText(rawReply)
    });

  } catch (error) {
    console.error("Chat API error:", error);

    return jsonResponse({
      success: false,
      error: "An unexpected server error occurred."
    }, 500);
  }
}
