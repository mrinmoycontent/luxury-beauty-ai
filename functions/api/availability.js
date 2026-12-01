
export async function onRequestGet({ request, env }) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store, no-cache, must-revalidate",
  };

  try {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(
        JSON.stringify({ error: "Supabase configuration is missing." }),
        { status: 500, headers }
      );
    }

    const url = new URL(request.url);
    const date = url.searchParams.get("date");

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return new Response(
        JSON.stringify({ error: "A valid date in YYYY-MM-DD format is required." }),
        { status: 400, headers }
      );
    }

    const parsedDate = new Date(`${date}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      return new Response(
        JSON.stringify({ error: "Invalid calendar date." }),
        { status: 400, headers }
      );
    }

    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

    const response = await fetch(
      `${supabaseUrl}/rest/v1/rpc/get_available_slots`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ p_date: date }),
      }
    );

    const responseText = await response.text();

    if (!response.ok) {
      return new Response(
        JSON.stringify({
          error: "Supabase could not retrieve appointment availability.",
          details: responseText.slice(0, 1000),
        }),
        { status: response.status, headers }
      );
    }

    let slots;

    try {
      slots = JSON.parse(responseText);
    } catch {
      return new Response(
        JSON.stringify({ error: "Supabase returned an invalid response." }),
        { status: 502, headers }
      );
    }

    return new Response(
      JSON.stringify({ date, slots }),
      { status: 200, headers }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: "Availability service failed.",
        details: error.message,
      }),
      { status: 500, headers }
    );
  }
}
