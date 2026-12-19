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
    const scan = await db.rpc("queue_orphans");
    if (scan.error) throw scan.error;
    const { data, error } = await db
      .from("file_cleanup")
      .select("file_path")
      .limit(100);
    if (error) throw error;
    if (data.length) {
      const paths = data.map((r) => r.file_path);
      const result = await db.storage.from("documents").remove(paths);
      if (result.error) throw result.error;
      const ack = await db.from("file_cleanup").delete().in("file_path", paths);
      if (ack.error) throw ack.error;
    }
    return Response.json({ removed: data.length });
  } catch {
    return Response.json({ error: "cleanup failed" }, { status: 500 });
  }
});
