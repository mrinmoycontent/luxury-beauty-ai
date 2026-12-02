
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

export async function onRequestPost({ request, env }) {
  try {
    const origin = request.headers.get("Origin");

    if (origin !== ALLOWED_ORIGIN) {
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

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonResponse({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const rating = Number(body.rating);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return jsonResponse({
        success: false,
        error: "Please select a rating from 1 to 5."
      }, 400);
    }

    const response = await fetch(
      `${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/chat_reviews`,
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
      console.error("Review save failed:", await response.text());

      return jsonResponse({
        success: false,
        error: "Unable to save your review. Please try again."
      }, 500);
    }

    return jsonResponse({
      success: true,
      message: "Thank you for rating Glow Beauty AI!"
    });

  } catch (error) {
    console.error("Review API error:", error);

    return jsonResponse({
      success: false,
      error: "An unexpected error occurred."
    }, 500);
  }
}
