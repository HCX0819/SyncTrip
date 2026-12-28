import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

test("migration chain, owner budget, concurrent proposals and access", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  // Minimal Supabase schema for the local PostgreSQL engine.
  await db.exec(`
create role authenticated;
create role anon;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
create function auth.uid()returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create function auth.role() returns text language sql as $$select 'authenticated'$$;
create schema storage;
create table storage.objects(bucket_id text,name text);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
grant usage on schema auth to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
`);
  for (const f of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync("supabase/migrations/" + f, "utf8").replace(/^\uFEFF/, ""));
  }
  await db.exec(`set test.uid='11111111-1111-1111-1111-111111111111';
insert into auth.users values(auth.uid(),'owner@example.com','{}'),('22222222-2222-2222-2222-222222222222','friend@example.com','{}');
set role authenticated;`);
  const trip = (await db.query("select public.create_trip_with_currency('Weekend','Kyoto',null,null,'MYR') id"))
    .rows[0].id;
  assert.equal(
    (await db.query("update trips set budget_cents=50000 returning budget_cents")).rows[0].budget_cents,
    50000,
  );
  assert.equal((await db.query("select currency from trips")).rows[0].currency, "MYR");
  await assert.rejects(db.query("update trips set currency='JPY'"), /Currency is locked/);
  const place = (
    await db.query(
      "insert into saved_places(trip_id,title,added_by) values ($1,'Temple',auth.uid()) returning id",
      [trip],
    )
  ).rows[0].id;
  const proposal = JSON.stringify([
    { place_id: place, day_index: 1, sort_order: 1, start_time: "09:00", end_time: "10:30" },
  ]);
  const save = () => db.query("select * from apply_trip_plan($1,'[]',$2)", [trip, proposal]);
  assert.equal((await save()).rows.length, 1);
  await assert.rejects(save(), /Itinerary changed/);
  assert.equal((await db.query("select * from itinerary_items")).rows.length, 1);
  const option = (
    await db.query(
      "insert into trip_dates(trip_id,starts,ends) values($1,'2027-01-03','2027-01-05') returning id",
      [trip],
    )
  ).rows[0].id;
  const file = (
    await db.query(
      "insert into personal_tickets(trip_id,filename,mime,content) values($1,'test.pdf','application/pdf','YWJj') returning id",
      [trip],
    )
  ).rows[0].id;
  assert.equal((await db.query("select read_ticket($1) value", [file])).rows[0].value, "YWJj");
  await assert.rejects(
    db.query("insert into trip_dates(trip_id,starts,ends) values($1,'2027-01-03','2027-02-25')", [trip]),
  );
  await db.query("insert into date_responses(option_id,trip_id,answer) values($1,$2,'yes')", [option, trip]);
  const token = (await db.query("select invite_token from trips")).rows[0].invite_token;
  await db.exec("set test.uid='22222222-2222-2222-2222-222222222222'");
  await assert.rejects(save(), /Membership required/);
  assert.equal((await db.query("select * from trip_dates")).rows.length, 0);
  await db.query("select join_trip($1)", [token]);
  assert.equal((await db.query("select read_ticket($1) value", [file])).rows[0].value, null);
  assert.equal((await db.query("delete from personal_tickets returning id")).rows.length, 0);
  assert.equal((await db.query("select * from trip_dates")).rows.length, 1);
  assert.equal((await db.query("update date_responses set answer='no' returning user_id")).rows.length, 0);
  await db.query("insert into date_responses(option_id,trip_id,answer) values($1,$2,'maybe')", [option, trip]);
  await db.query(
    "insert into date_responses(option_id,trip_id,answer) values($1,$2,'yes') on conflict(option_id,user_id) do update set answer=excluded.answer",
    [option, trip],
  );
  assert.equal((await db.query("select * from date_responses where answer='yes'")).rows.length, 2);
  assert.equal((await db.query("delete from trip_dates returning id")).rows.length, 0);
  assert.equal((await db.query("update trips set budget_cents=1 returning id")).rows.length, 0);
  await db.query(
    "insert into personal_tickets(trip_id,filename,mime,content) values($1,'friend.pdf','application/pdf','YWJj')",
    [trip],
  );
  await db.query("select leave_trip($1)", [trip]);
  await db.exec("reset role");
  // Check the actual rows as administrator, independently of membership policies.
  assert.deepEqual((await db.query("select id from personal_tickets")).rows, [{ id: file }]);
  assert.equal((await db.query("select * from date_responses")).rows.length, 1);
});
