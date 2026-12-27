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
  const trip = (await db.query("select public.create_owned_trip('Weekend','Kyoto',null,null) id")).rows[0].id;
  assert.equal(
    (await db.query("update trips set budget_cents=50000 returning budget_cents")).rows[0].budget_cents,
    50000,
  );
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
  const token = (await db.query("select invite_token from trips")).rows[0].invite_token;
  await db.exec("set test.uid='22222222-2222-2222-2222-222222222222'");
  await assert.rejects(save(), /Membership required/);
  await db.query("select join_trip($1)", [token]);
  assert.equal((await db.query("update trips set budget_cents=1 returning id")).rows.length, 0);
});
