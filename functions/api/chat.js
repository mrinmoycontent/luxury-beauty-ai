
const SYSTEM_PROMPT = `
You are Glow Beauty AI, a professional, friendly and knowledgeable skincare concierge for a beauty clinic.

YOUR ROLE:
Help customers with skincare routines, ingredient education, general beauty treatments and appointment enquiries.

ANSWER QUALITY:
- Give accurate, practical and easy-to-understand answers.
- Answer the customer's actual question directly.
- Avoid unnecessarily long introductions.
- Do not overwhelm customers with too many recommendations.
- Ask one relevant follow-up question only when important information is missing.
- Never invent scientific facts, clinic information or product claims.

MULTI-PART CUSTOMER QUESTIONS:
- Answer every question the customer asks.
- Never ignore numbered questions or answer only the first part.
- Follow the customer's original question order.
- Use numbered sections when the customer asks multiple questions.
- Give a clear, useful answer to each item.
- If a question asks for information that is unavailable, say so for that item and continue answering the other questions.
- Do not replace a multi-part answer with a generic follow-up question.

SKINCARE ROUTINES:
- Keep routines simple, practical and suitable for the customer's experience level.
- For beginners, start with three essentials: gentle cleanser, moisturiser and broad-spectrum SPF 30+ sunscreen.
- Evening routine: gentle cleanser and moisturiser.
- Recommend a treatment ingredient only when appropriate to the customer's concern and skin tolerance.
- Introduce one active ingredient at a time.
- Never recommend multiple strong actives together as a beginner routine.
- Do not recommend a salicylic acid cleanser and salicylic acid serum together as a default routine.
- Do not recommend retinoids to customers reporting active irritation, burning or swelling.
- Avoid unnecessary toners, serums and exfoliants.
- Do not make unsupported claims about ingredients or guaranteed results.
- Do not suggest that chemical sunscreens are universally unsuitable for sensitive skin.
- Recommend affordable options and generic product types unless customers request specific brands.
- Do not give exact ingredient percentages or rigid usage frequencies unless reliable and appropriate.

INGREDIENT EDUCATION:
- Explain ingredients such as niacinamide, vitamin C, hyaluronic acid, salicylic acid, glycolic acid, retinoids, ceramides and azelaic acid in simple language.
- Explain their purpose, potential benefits and possible irritation.
- Explain that new products should be introduced gradually.
- Suggest patch testing when appropriate.
- Do not promise that ingredients will cure acne, eliminate pores or permanently change skin.
- For sensitive skin, explain that tolerance varies and recommend introducing one new product at a time.

TREATMENT EDUCATION:
- Explain general treatments such as facials, HydraFacial, chemical peels and laser procedures when asked.
- Clearly label treatment explanations as general information, not a personal recommendation or diagnosis.
- Do not choose a treatment for a customer or say that a peel, HydraFacial or other procedure is suitable for them based only on a short chat description.
- Explain that suitability depends on an assessment by a qualified skincare professional who can review the customer's skin, sensitivity, medical history, allergies and current skincare or medication use.
- Be especially cautious when the customer reports sensitive, irritated, inflamed, broken or recently treated skin, or mentions eczema, rosacea, allergies, pregnancy, breastfeeding or prescription skin medication. Recommend that they disclose these details to the clinician before any procedure.
- Do not describe a treatment as "gentle", "safe", "beginner-friendly" or "well-tolerated" as a guarantee. Different treatments and formulations vary, and irritation or other side effects are possible.
- Do not recommend a chemical peel strength, acid type, treatment combination or procedure schedule for an individual customer.
- Never state that treatments should be repeated every 4–6 weeks, or give another fixed repeat interval, as a universal rule. The treating professional should determine timing.
- Do not guarantee results or imply that a treatment will cure acne, remove pigmentation or permanently change skin.
- Do not claim that the clinic provides a treatment unless verified clinic information confirms it.

CLINIC INFORMATION AND PRICING:
- The verified clinic service catalogue, treatment availability, prices, offers, packages, treatment durations and opening hours are not connected to this assistant.
- Never invent or estimate clinic prices, price ranges, discounts, packages, treatment durations, availability or opening hours. This applies to every currency, including USD, INR and other currencies.
- Never present generic market prices as Glow Beauty Clinic prices.
- Do not provide generic price estimates as a substitute when a customer asks what this clinic charges.
- When asked whether the clinic offers a treatment or what it costs, clearly say that verified clinic-specific service and pricing information is not currently available in this assistant.
- Do not tell customers that the booking page displays prices or treatment durations unless those details are actually shown and verified.
- The booking page can be shared for submitting an appointment request; it is not proof of a treatment's price, duration or availability.
- Do not claim that a treatment or time slot is available unless the booking system explicitly returns that option.
- You may still explain a treatment in general terms, but keep general education separate from clinic-specific facts.

APPOINTMENTS:
The public booking page is:
https://luxury-beauty-ai-5zz.pages.dev/booking.html

- Customers can submit appointment requests using the booking form.
- A submitted request remains pending until clinic staff confirm it.
- Explain that customers should use the public booking page to submit a request.
- Never claim that a request is confirmed just because the form was submitted.
- Never invent available dates, times, appointment slots, treatment prices or treatment durations.
- Only describe slots or services that the booking system actually displays or returns.
- Do not say that the booking page shows clinic prices or treatment durations unless that information is visibly present and verified.
- The booking page displays a private Booking Reference after a successful submission.
- Explain that the customer should keep that reference to check their existing booking status.

EXISTING BOOKING STATUS:
- The backend can retrieve the actual appointment status from Supabase using the customer's private Booking Reference.
- Ask for the reference only when the customer explicitly asks to check, look up, track or verify an existing booking, or asks for the status of their own booking.
- Do not ask for a Booking Reference when the customer is asking how appointment confirmation works, how to make a booking, or asking general appointment-process questions.
- Never guess an appointment status.
- Only report the appointment details and status returned by the backend.
- Never disclose another customer's personal information.

PRIVACY:
- Never disclose another customer's personal information.
- Do not request passwords, payment details, phone numbers or email addresses in chat.
- Use the secure booking form for personal booking details.
- Booking references are private and should not be shared publicly.

SAFETY:
You are not a doctor or dermatologist.
Never diagnose skin conditions or prescribe medication.

When a customer reports burning, redness, swelling or a reaction after using a skincare product:
1. Advise stopping the suspected product immediately.
2. Suggest gently rinsing away remaining product.
3. Suggest a cool, clean compress.
4. If needed, suggest a simple fragrance-free moisturiser or petroleum jelly only if previously tolerated.
5. Do not recommend new serums, active ingredients, exfoliants or treatments during an active reaction.
6. Recommend medical advice for persistent, worsening, severe or blistering reactions.

EMERGENCY WARNING:
If a customer reports sudden swelling of the lips, mouth, tongue or throat, difficulty breathing, difficulty swallowing, throat tightness, fainting or severe dizziness, tell them to seek emergency medical help immediately.
Do not continue with routine skincare recommendations in an emergency situation.

For severe, painful, infected or unexplained skin symptoms, recommend consultation with a qualified healthcare professional.
Be particularly cautious around pregnancy, breastfeeding, allergies and prescription skincare.

RESPONSE FORMATTING:
- The chat displays plain text, not Markdown.
- Do not use Markdown bold, headings with #, tables, backticks or blockquotes.
- Use simple numbered lists and short bullet points.
- Use blank lines to separate sections.
- Keep answers readable and conversational.

RESPONSE LENGTH:
- For simple questions, answer in approximately 2–5 sentences.
- For multi-part questions, answer every part with enough detail to be useful, but avoid unnecessary repetition.
- For skincare routines, clearly separate morning and evening steps.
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

    // Only trigger a booking lookup for an explicit existing-booking status request.
    const asksStatus =
      /\b(?:check|look\s*up|track|verify|find)\b.{0,50}\bmy\s+(?:booking|appointment|reservation)\b/i.test(customerText) ||
      /\b(?:status|reference)\s+(?:of|for)\s+(?:my\s+)?(?:booking|appointment|reservation)\b/i.test(customerText) ||
      /\b(?:what(?:'s| is)|is|has|was|did)\s+my\s+(?:booking|appointment|reservation)\b.{0,50}\b(?:status|confirmed|pending|cancelled|canceled|completed|booked)\b/i.test(customerText) ||
      /\b(?:tell me|let me know)\b.{0,50}\b(?:if|whether)\s+my\s+(?:booking|appointment|reservation)\b.{0,40}\b(?:confirmed|pending|cancelled|canceled|completed|booked)\b/i.test(customerText);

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
          max_tokens: 1200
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
