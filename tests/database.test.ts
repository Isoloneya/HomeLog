import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
test("RLS, single-use invites, ownership, validation, storage paths and cascades", async () => {
  const db = new PGlite();
  const sql = (s: string) => db.query(s);
  const one = async (s: string) =>
    Object.values((await sql(s)).rows[0] as object)[0];
  const ids = ["1", "2", "3"].map((n) => n.repeat(32));
  const login = (n: number) =>
    db.exec("set role authenticated;set request.uid='" + ids[n] + "'");
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.uid')::uuid$$;
 insert into auth.users values('${ids.join("'),('")}');
 create schema storage;create table storage.objects(name text,bucket_id text,owner_id text,metadata jsonb,created_at timestamptz default now());
 alter table storage.objects enable row level security;
 grant usage on schema auth,storage to authenticated;
 grant select,insert on storage.objects to authenticated;
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);`);
  await db.exec(
    readFileSync("supabase/migrations/20261219132827_homelog.sql", "utf8"),
  );
  await login(0);
  const h = await one("insert into homes(name) values('Home') returning id");
  const invite = await one(
    `insert into invites(home_id) values('${h}') returning token`,
  );
  const add = (price = 10) =>
    one(
      `insert into items(home_id,name,category,room,purchased_on,price,warranty_months) values('${h}','TV','TV','Room','2020-01-01',${price},12) returning id`,
    );
  const id = await add();
  await assert.rejects(add(-1), /check constraint/);
  const path = h + "/" + id + "/test.jpeg";
  await sql(
    `insert into storage.objects values('${path}','documents',auth.uid()::text,'{"size":12,"mimetype":"image/jpeg"}')`,
  );
  await sql(
    `insert into documents(item_id,kind,file_path) values('${id}','Фото','${path}')`,
  );
  await assert.rejects(
    sql(
      `insert into reminders(item_id,title,due_on) values('${id}','Test','2020-01-01')`,
    ),
    /past_date/,
  );
  await login(1);
  assert.equal(await one("select count(*) from homes"), 0);
  assert.equal(await one("select count(*) from storage.objects"), 0);
  await assert.rejects(add(), /row-level/);
  const accept = () => one(`select accept_invite('${invite}')`);
  assert.equal(await accept(), h);
  assert.equal(await one("select count(*) from storage.objects"), 1);
  await assert.rejects(
    sql(`insert into invites(home_id) values('${h}')`),
    /row-level/,
  );
  await assert.rejects(
    sql("update items set created_by=auth.uid()"),
    /permission/,
  );
  assert.equal((await sql("update items set name='Monitor'")).affectedRows, 1);
  assert.equal((await sql("delete from homes")).affectedRows, 0);
  await add();
  assert.equal((await sql("delete from items")).affectedRows, 1);
  await assert.rejects(
    sql("select * from daily_notifications()"),
    /permission/,
  );
  await sql("insert into push_tokens(token) values('device')");
  // Freeze Kyiv's calendar for the anniversary boundary, including leap years.
  await db.exec(`reset role;
    create or replace function private.today() returns date language sql stable
    set search_path='' as $$ select date '2025-01-29' $$;
    set role authenticated;`);
  await sql("update items set purchased_on='2024-02-29', warranty_months=12");
  await sql(
    `insert into reminders(item_id,title,due_on) values
       ('${id}','Filter',private.today()),
       ('${id}','Done',private.today()),
       ('${id}','Tomorrow',private.today()+1)`,
  );
  await sql("update reminders set done=true where title='Done'");
  await db.exec("set role service_role");
  assert.equal(
    await one(
      "select body from daily_notifications() where title='Обслуговування'",
    ),
    "Monitor · Filter",
  );
  assert.equal(
    await one(
      "select count(*) from daily_notifications() where title='Обслуговування'",
    ),
    1,
  );
  assert.equal(
    await one(
      "select count(*) from daily_notifications() where title='Гарантія закінчується за 30 днів' and token='device'",
    ),
    1,
  );
  await db.exec("reset role");
  const expired = await one(
    `insert into invites(home_id,expires_at) values('${h}',now()-interval '1 day') returning token`,
  );
  await login(2);
  await assert.rejects(
    one(`select accept_invite('${expired}')`),
    /invalid_invite/,
  );
  await assert.rejects(accept(), /invalid_invite/);
  await login(0);
  assert.equal(
    (await sql("delete from home_members where role='member'")).affectedRows,
    1,
  );
  await login(1);
  assert.equal(await one("select count(*) from items"), 0);
  await login(0);
  await sql("delete from homes");
  await db.exec("reset role");
  assert.equal(await one("select count(*) from documents"), 0);
  assert.equal(await one("select file_path from file_cleanup"), path);
  await db.exec(
    "insert into storage.objects(name,bucket_id,created_at) values('stale','documents',now()-interval '2 days'),('recent','documents',now()); set role service_role;select queue_orphans()",
  );
  assert.equal(await one("select count(*) from file_cleanup"), 2);
  await db.close();
});
