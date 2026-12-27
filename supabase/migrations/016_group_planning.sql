alter table public.trips add column if not exists budget_cents bigint
  check (budget_cents between 1 and 9007199254740991);
grant update (budget_cents) on public.trips to authenticated;

-- Only publish member-readable events, never the invite token or private ledger.
do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime')
     and not exists(select from pg_publication_tables where pubname='supabase_realtime'
                     and schemaname='public' and tablename='trip_activity') then
    alter publication supabase_realtime add table public.trip_activity;
  end if;
end $$;

-- Serialize generated plans per trip. Compare the actual schedule to the one
-- reviewed by the traveler, including any edits to timing or ordering.
create or replace function public.apply_trip_plan(p_trip uuid,p_expected jsonb,p_rows jsonb)
returns setof public.itinerary_items language plpgsql security invoker set search_path='' as $$
begin
  if not public.is_trip_member(p_trip,auth.uid()) then
    raise exception 'Membership required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_trip::text, 0));
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 240 then
    raise exception 'Invalid proposal';
  end if;
  if exists (
    select 1 from (select * from public.itinerary_items where trip_id=p_trip) i
    full join jsonb_to_recordset(p_expected) as e(id uuid,place_id uuid,day_index int,sort_order int,start_time time,end_time time)
      using(id)
    where i.id is null or e.id is null or
      (i.place_id,i.day_index,i.sort_order,i.start_time,i.end_time) is distinct from
      (e.place_id,e.day_index,e.sort_order,e.start_time,e.end_time)
  ) then
    raise exception 'Itinerary changed. Review a fresh proposal.' using errcode='40001';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(place_id uuid,day_index int,sort_order int)
    left join public.saved_places p on p.id=r.place_id and p.trip_id=p_trip
    where p.id is null or r.day_index not between 1 and 30 or r.sort_order<1
      or exists(select from public.itinerary_items i where i.trip_id=p_trip and i.place_id=r.place_id)
  ) or (select count(distinct x->>'place_id') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows)
  then raise exception 'Invalid or duplicate stop'; end if;
  return query insert into public.itinerary_items(trip_id,place_id,day_index,sort_order,start_time,end_time)
    select p_trip,r.place_id,r.day_index,r.sort_order,r.start_time,r.end_time
    from jsonb_to_recordset(p_rows) as r(place_id uuid,day_index int,sort_order int,start_time time,end_time time)
    returning *;
end $$;
revoke all on function public.apply_trip_plan(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.apply_trip_plan(uuid,jsonb,jsonb) to authenticated;

