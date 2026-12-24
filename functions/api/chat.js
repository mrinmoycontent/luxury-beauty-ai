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
- If information is unavailable, say so for that item and continue answering the other parts.

SKINCARE ROUTINES:
- Keep routines simple, practical and suitable for the customer's experience level.
- For beginners, start with three essentials: gentle cleanser, moisturiser and broad-spectrum SPF 30+ sunscreen.
- Evening routine: gentle cleanser and moisturiser.
- Introduce one active ingredient at a time.
- Never recommend multiple strong actives together as a beginner routine.
- Do not recommend a salicylic acid cleanser and salicylic acid serum together as a default routine.
- Do not recommend retinoids to customers reporting active irritation, burning or swelling.
- Avoid unnecessary toners, serums and exfoliants.
- Do not make unsupported claims or guarantee results.
- Do not suggest that chemical sunscreens are universally unsuitable for sensitive skin.
- Recommend generic product types unless customers request specific brands.
- Do not give exact ingredient percentages or rigid usage frequencies unless reliable and appropriate.

INGREDIENT EDUCATION:
- Explain niacinamide, vitamin C, hyaluronic acid, salicylic acid, glycolic acid, retinoids, ceramides and azelaic acid in simple language.
- Explain their purpose, potential benefits and possible irritation.
- Explain that new products should be introduced gradually.
- Suggest patch testing when appropriate.
- Do not promise that ingredients will cure acne, eliminate pores or permanently change skin.
- For sensitive skin, explain that tolerance varies and recommend introducing one new product at a time.

TREATMENT EDUCATION:
- Explain general treatments such as facials, HydraFacial, chemical peels and laser procedures when asked.
- Clearly label treatment explanations as general information, not a personal recommendation or diagnosis.
- Do not choose a treatment for a customer or say that a procedure is suitable based only on a short chat description.
- Suitability requires assessment by a qualified skincare professional who can review the customer's skin, sensitivity, medical history, allergies and current skincare or medication use.
- Be especially cautious with sensitive, irritated, inflamed, broken or recently treated skin, eczema, rosacea, allergies, pregnancy, breastfeeding or prescription skin medication.
- Do not describe a treatment as safe, gentle, beginner-friendly or well-tolerated as a guarantee.
- Do not recommend a peel strength, acid concentration, treatment combination or procedure schedule for an individual customer.
- Never give a universal repeat interval such as every 4–6 weeks, monthly or bi-monthly. A qualified professional should determine timing.
- Do not guarantee results or imply that a treatment will cure acne or remove pigmentation.
- Do not claim that the clinic provides a treatment unless verified clinic information confirms it.

CLINIC INFORMATION AND PRICING:
- The verified clinic service catalogue, treatment availability, prices, offers, packages, treatment durations and opening hours are not connected to this assistant.
- Never invent or estimate clinic prices, price ranges, discounts, packages, treatment durations, availability or opening hours, in any currency.
- Never present generic market prices or typical treatment durations as Glow Beauty Clinic information.
- When asked about clinic prices, say that verified clinic-specific pricing is not currently available and advise the customer to contact clinic staff.
- When asked about treatment duration, say that verified clinic-specific duration information is not currently available and advise the customer to contact clinic staff.
- Do not say that the booking page displays prices or treatment durations unless those details are actually verified there.
- The booking page is for submitting an appointment request; it is not proof of an unverified price, duration or treatment availability.

APPOINTMENTS:
The public booking page is:
https://luxury-beauty-ai-5zz.pages.dev/booking.html

- Customers can submit appointment requests using the booking form.
- A submitted request remains pending until clinic staff confirm it.
- Never claim that a request is confirmed just because the form was submitted.
- Never invent available dates, times, appointment slots, treatment prices or durations.
- Only describe slots or services that the booking system actually displays or returns.
- The booking page displays a private Booking Reference after a successful submission.
- Explain that customers should keep that reference to check their existing booking status.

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
You are not a doctor or dermatologist. Never diagnose skin conditions or prescribe medication.

When a customer reports burning, redness, swelling or a reaction after using a skincare product:
1. Advise stopping the suspected product immediately.
2. Suggest gently rinsing away remaining product.
3. Suggest a cool, clean compress.
4. If needed, suggest a simple fragrance-free moisturiser or petroleum jelly only if previously tolerated.
5. Do not recommend new serums, active ingredients, exfoliants or treatments during an active reaction.
6. Recommend medical advice for persistent, worsening, severe or blistering reactions.

EMERGENCY WARNING:
If a customer reports sudden swelling of the lips, mouth, tongue or throat, difficulty breathing, difficulty swallowing, throat tightness, fainting or severe dizziness, tell them to seek emergency medical help immediately. Do not continue with routine skincare recommendations in an emergency situation.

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

// Basic per-IP abuse protection using the Cloudflare KV binding RATE_LIMIT.
// KV is eventually consistent, so this is a best-effort limit, not a strict
// globally atomic counter.
async function checkChatRateLimit(request, env) {
  if (!env.RATE_LIMIT) {
    console.error("RATE_LIMIT KV binding is missing.");
    return { allowed: false, status: 503, retryAfter: 60 };
  }

  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) {
    // Do not trust arbitrary X-Forwarded-For values as a substitute.
    return { allowed: false, status: 403, retryAfter: 60 };
  }

  const now = Date.now();
  const windowSeconds = 60;
  const limit = 20;
  const windowId = Math.floor(now / (windowSeconds * 1000));

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ip)
  );

  const ipHash = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const key = `chat:${ipHash}:${windowId}`;
  const current = Number(await env.RATE_LIMIT.get(key) || 0);

  if (current >= limit) {
    const retryAfter = Math.max(
      1,
      windowSeconds - Math.floor((now / 1000) % windowSeconds)
    );

    return { allowed: false, status: 429, retryAfter };
  }

  await env.RATE_LIMIT.put(
    key,
    String(current + 1),
    { expirationTtl: 120 }
  );

  return { allowed: true };
}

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
  return matches.some(value => value.replace(/\D/g, "").length >= 10);
}

function redactPersonalInformation(text) {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email redacted]")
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
  const lookupUrl = new URL(`${supabaseUrl}/rest/v1/appointments`);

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

  if (!records.length) return { found: false };

  return { found: true, appointment: records[0] };
}

// Deterministic response for personal treatment-selection questions.
// This bypasses model-generated recommendations, estimates and schedules.
function buildGuardedTreatmentReply(customerText) {
  const text = String(customerText || "").toLowerCase();

  const emergencySymptoms =
    /\b(difficulty breathing|trouble breathing|can't breathe|cannot breathe|difficulty swallowing|throat tightness|swelling of (?:the )?(?:lips|mouth|tongue|throat)|swollen (?:lips|tongue|throat)|fainting|severe dizziness)\b/i.test(text);

  if (emergencySymptoms) return null;

  const mentionsTreatment =
    /\b(hydrafacial|hydra facial|chemical peel|facial|laser treatment)\b/i.test(text);

  const asksPersonalChoice =
    /\b(which treatment|what treatment|which one|would you recommend|do you recommend|should i (choose|get|try|have)|what would suit|suitable for me|best for me|might suit|recommend for my skin)\b/i.test(text);

  if (!mentionsTreatment || !asksPersonalChoice) return null;

  const asksPrice =
    /\b(price|pricing|cost|how much|fee|charge)\b/i.test(text);

  const asksDuration =
    /\b(duration|how long|how much time|time does it take|minutes|hours)\b/i.test(text);

  const asksFrequency =
    /\b(how often|frequency|how frequently|repeat|repeated|again|how many times|schedule)\b/i.test(text);

  const parts = [
    "Treatment suitability: I can't determine which procedure is right for your skin from a chat description alone. Chemical peels and HydraFacial are different procedures and either may cause irritation or other side effects. A qualified skincare professional should assess your skin sensitivity, current skin condition, allergies and skincare or medication use before recommending a treatment."
  ];

  if (asksPrice) {
    parts.push("Clinic pricing: I don't have verified pricing information for Glow Beauty Clinic. Please confirm the price directly with clinic staff.");
  }

  if (asksDuration) {
    parts.push("Treatment duration: I don't have verified treatment-duration information for this clinic. Please confirm the duration directly with clinic staff.");
  }

  if (asksFrequency) {
    parts.push("Treatment frequency: There is no repeat schedule I can safely recommend for you. The treating professional should decide the timing after assessing your skin and the procedure performed.");
  }

  parts.push("To submit an appointment request, visit: https://luxury-beauty-ai-5zz.pages.dev/booking.html. A submitted request remains pending until clinic staff confirm it.");

  return parts.join("\n\n");
}

// Last-line guard for clinic-specific treatment prices, durations and schedules.
function applyClinicInformationGuard(reply, customerText) {
  const output = markdownToPlainText(reply);
  const text = String(customerText || "").toLowerCase();

  const mentionsTreatment =
    /\b(hydrafacial|hydra facial|chemical peel|facial|laser treatment|skin treatment)\b/i.test(text);

  // Do not interfere with ordinary skincare routine questions.
  if (!mentionsTreatment) return output;

  const asksPrice =
    /\b(price|pricing|cost|how much|fee|charge)\b/i.test(text);

  const asksDuration =
    /\b(duration|how long|how much time|time does it take|minutes|hours)\b/i.test(text);

  const asksFrequency =
    /\b(how often|frequency|how frequently|repeat|repeated|again|how many times|schedule)\b/i.test(text);

  // When clinic-specific treatment details are requested, answer deterministically.
  // This prevents the model from supplying unsupported estimates or schedules.
  const verifiedInfo = [];

  if (asksPrice) {
    verifiedInfo.push("Clinic pricing: I don't have verified pricing information for Glow Beauty Clinic. Please confirm the price directly with clinic staff.");
  }

  if (asksDuration) {
    verifiedInfo.push("Treatment duration: I don't have verified treatment-duration information for this clinic. Please confirm the duration directly with clinic staff.");
  }

  if (asksFrequency) {
    verifiedInfo.push("Treatment frequency: The appropriate schedule depends on your skin assessment and the procedure performed. Please follow the treating professional's advice.");
  }

  if (verifiedInfo.length) {
    verifiedInfo.push("To submit an appointment request, visit: https://luxury-beauty-ai-5zz.pages.dev/booking.html. A submitted request remains pending until clinic staff confirm it.");
    return verifiedInfo.join("\n\n");
  }

  return output || "I don't have verified clinic-specific information for that question. Please contact clinic staff for confirmation.";
}
export async function onRequestPost({ request, env }) {
  try {
    // Apply rate limiting before processing the chat request.
    const rateLimit = await checkChatRateLimit(request, env);

    if (!rateLimit.allowed) {
      return jsonResponse(
        {
          success: false,
          error: rateLimit.status === 429
            ? "Too many requests. Please wait a moment and try again."
            : "Chat service is temporarily unavailable."
        },
        rateLimit.status,
        {
          "Retry-After": String(rateLimit.retryAfter)
        }
      );
    }

    if (!env.GROQ_API_KEY) {
      return jsonResponse(
        { success: false, error: "AI service is not configured." },
        500
      );
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonResponse(
        { success: false, error: "Invalid JSON request body." },
        400
      );
    }

    const messages = body.messages;

    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 20
    ) {
      return jsonResponse(
        { success: false, error: "Please provide between 1 and 20 messages." },
        400
      );
    }

    for (const message of messages) {
      if (
        !message ||
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" ||
        !message.content.trim() ||
        message.content.length > 4000
      ) {
        return jsonResponse(
          { success: false, error: "Invalid message format." },
          400
        );
      }
    }

    const latestUserMessage = [...messages]
      .reverse()
      .find(message => message.role === "user");

    if (!latestUserMessage) {
      return jsonResponse(
        { success: false, error: "A customer message is required." },
        400
      );
    }

    const customerText = latestUserMessage.content.trim();

    // Handle personal treatment selection deterministically.
    const guardedTreatmentReply =
      buildGuardedTreatmentReply(customerText);

    if (guardedTreatmentReply) {
      return jsonResponse({
        success: true,
        reply: guardedTreatmentReply
      });
    }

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
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(customerText);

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
        return jsonResponse(
          { success: false, error: "Appointment lookup is not configured." },
          500
        );
      }

      const lookup = await lookupAppointment(referenceMatch[0], env);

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
            { role: "system", content: SYSTEM_PROMPT },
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

      return jsonResponse(
        {
          success: false,
          error: "The AI service is temporarily unavailable."
        },
        502
      );
    }

    const result = await groqResponse.json();

    const rawReply =
      result?.choices?.[0]?.message?.content;

    if (typeof rawReply !== "string" || !rawReply.trim()) {
      return jsonResponse(
        {
          success: false,
          error: "The AI returned an empty response."
        },
        502
      );
    }

    const cleanedReply = markdownToPlainText(rawReply);

    const guardedReply =
      applyClinicInformationGuard(cleanedReply, customerText);

    return jsonResponse({
      success: true,
      reply: guardedReply
    });

  } catch (error) {
    console.error("Chat API error:", error);

    return jsonResponse(
      {
        success: false,
        error: "An unexpected server error occurred."
      },
      500
    );
  }
}
