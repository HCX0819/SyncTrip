-- Polls are visible to members. Only the voter can change an answer.
create table public.trip_dates (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 author uuid default auth.uid() references auth.users on delete set null,
 starts date not null, ends date not null,
 check (ends-starts between 0 and 29),
 unique(trip_id,starts,ends), unique(id,trip_id)
);
create table public.date_responses (
 option_id uuid not null, trip_id uuid not null,
 user_id uuid not null default auth.uid(),
 answer text not null check(answer in ('yes','maybe','no')),
 foreign key(option_id,trip_id) references public.trip_dates(id,trip_id) on delete cascade,
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id) on delete cascade,
 primary key(option_id,user_id)
);
alter table public.trip_dates enable row level security;
alter table public.date_responses enable row level security;
revoke all on public.trip_dates,public.date_responses from public,anon,authenticated;
grant select,insert,delete on public.trip_dates to authenticated;
grant select,insert,update on public.date_responses to authenticated;
create policy dates_view on public.trip_dates for select to authenticated
 using(public.is_trip_member(trip_id,auth.uid()));
create policy dates_add on public.trip_dates for insert to authenticated
 with check(author=auth.uid() and public.is_trip_member(trip_id,auth.uid()));
create policy dates_remove on public.trip_dates for delete to authenticated
 using(public.is_trip_owner(trip_id,auth.uid()) or (author=auth.uid() and public.is_trip_member(trip_id,auth.uid())));
create policy responses_view on public.date_responses for select to authenticated
 using(public.is_trip_member(trip_id,auth.uid()));
create policy responses_add on public.date_responses for insert to authenticated
 with check(user_id=auth.uid() and public.is_trip_member(trip_id,auth.uid()));
create policy responses_change on public.date_responses for update to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid() and public.is_trip_member(trip_id,auth.uid()));

-- Store small personal attachments separately from shared trip data.
-- Composite FK removes files if the member leaves or the trip is deleted.
create table public.personal_tickets (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null,
 user_id uuid not null default auth.uid(),
 filename text not null check(length(filename) between 1 and 150),
 mime text not null check(mime in ('application/pdf','image/jpeg','image/png')),
 content text not null check(length(content)<=2796204 and octet_length(decode(content,'base64')) between 1 and 2097152),
 created_at timestamptz default now() not null,
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id) on delete cascade
);
create index ticket_owner on public.personal_tickets(user_id,trip_id);
alter table public.personal_tickets enable row level security;
revoke all on public.personal_tickets from public,anon,authenticated;
grant select,insert,delete on public.personal_tickets to authenticated;
create policy personal_only on public.personal_tickets to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());

do $$
begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
   alter publication supabase_realtime add table public.trip_dates,public.date_responses;
 end if;
end $$;


-- Download via POST RPC, outside service worker GET caching.
create function public.read_ticket(ticket_id uuid) returns text
language sql stable security invoker set search_path='' as $$
 select content from public.personal_tickets where id=ticket_id and user_id=auth.uid()
$$;
revoke all on function public.read_ticket(uuid) from public,anon;
grant execute on function public.read_ticket(uuid) to authenticated;
