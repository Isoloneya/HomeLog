import { createClient } from "npm:@supabase/supabase-js@2.120.1";
Deno.serve(async (request) => {
  const secret = request.headers.get("x-cron-secret");
  if (!secret || request.method !== "POST")
    return new Response(null, { status: 403 });
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  try {
    const auth = await db.rpc("homelog_cron_authorized", { candidate: secret });
    if (auth.error || auth.data !== true)
      return new Response(null, { status: 403 });
    let failed = 0;
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await db
        .rpc("daily_notifications")
        .range(offset, offset + 99);
      if (error) throw error;
      if (!data?.length) break;
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          data.map((event: { token: string; title: string; body: string }) => ({
            to: event.token,
            title: event.title,
            body: event.body,
            sound: "default",
            channelId: "default",
          })),
        ),
      });
      if (!response.ok) throw Error();
      const tickets = await response.json();
      if (!Array.isArray(tickets.data)) throw Error();
      failed += tickets.data.filter(
        (t: { status: string }) => t.status !== "ok",
      ).length;
      if (data.length < 100) break;
    }
    return Response.json({ failed }, { status: failed ? 502 : 200 });
  } catch {
    return Response.json({ error: "notification job failed" }, { status: 500 });
  }
});
