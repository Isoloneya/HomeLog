import assert from "node:assert/strict";

Deno.test(
  "daily worker authenticates, pages at 100 and detects rejected Expo tickets",
  async () => {
    const serve = Deno.serve;
    const originalFetch = globalThis.fetch;
    const get = Deno.env.get;
    let handler!: (req: Request) => Promise<Response>;
    const batches: Array<
      Array<{ to: string; title: string; body: string; channelId: string }>
    > = [];
    const events = Array.from({ length: 101 }, (_, i) => ({
      token: "fixture-" + i,
      title: "Обслуговування",
      body: "Радіо · Перевірка",
    }));
    let reject = false;
    try {
      Deno.serve = ((fn: typeof handler) => {
        handler = fn;
      }) as unknown as typeof Deno.serve;
      Deno.env.get = (key: string) =>
        key === "SUPABASE_URL"
          ? "https://db.invalid"
          : key === "SUPABASE_SERVICE_ROLE_KEY"
            ? "test-key"
            : get.call(Deno.env, key);
      globalThis.fetch = async (input, init) => {
        const req = new Request(input, init);
        const url = new URL(req.url);
        if (url.pathname === "/rest/v1/rpc/homelog_cron_authorized")
          return Response.json((await req.json()).candidate === "fixture");
        if (url.pathname === "/rest/v1/rpc/daily_notifications") {
          const offset = Number(url.searchParams.get("offset"));
          assert.equal(url.searchParams.get("limit"), "100");
          return Response.json(events.slice(offset, offset + 100));
        }
        assert.equal(url.href, "https://exp.host/--/api/v2/push/send");
        const messages = await req.json();
        batches.push(messages);
        return Response.json({
          data: messages.map((_: unknown, i: number) => ({
            status: reject && i === 0 ? "error" : "ok",
          })),
        });
      };
      await import("../supabase/functions/daily/index.ts");
      const run = (secret: string) =>
        handler(
          new Request("https://worker.invalid", {
            method: "POST",
            headers: { "x-cron-secret": secret },
          }),
        );
      assert.equal((await run("invalid")).status, 403);
      assert.equal(batches.length, 0);
      const result = await run("fixture");
      assert.equal(result.status, 200);
      assert.deepEqual(await result.json(), { failed: 0 });
      assert.deepEqual(
        batches.map((batch) => batch.length),
        [100, 1],
      );
      assert.deepEqual(
        batches.flat(),
        events.map(({ token, title, body }) => ({
          to: token,
          title,
          body,
          channelId: "default",
          sound: "default",
        })),
      );
      reject = true;
      const failed = await run("fixture");
      assert.equal(failed.status, 502);
      assert.deepEqual(await failed.json(), { failed: 2 });
    } finally {
      Deno.serve = serve;
      Deno.env.get = get;
      globalThis.fetch = originalFetch;
    }
  },
);
