-- A currency switch would otherwise change the meaning of stored minor units.
create function public.guard_trip_currency() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
 if new.currency is distinct from old.currency and (
    old.budget_cents is not null or exists(select from public.expenses where trip_id=old.id)
 ) then
   raise exception 'Currency is locked while a budget or expenses exist. Enter foreign expenses in their original currency.';
 end if;
 return new;
end $$;
create trigger trip_currency_guard before update of currency on public.trips
for each row execute function public.guard_trip_currency();

create function public.create_trip_with_currency(p_name text,p_destination text,p_start date,p_end date,p_currency text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare tid uuid;
begin
 if p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception 'Choose a currency'; end if;
 tid:=public.create_owned_trip(p_name,p_destination,p_start,p_end);
 update public.trips set currency=p_currency where id=tid;
 if not found then raise exception 'Could not set the trip currency'; end if;
 return tid;
end $$;
revoke all on function public.create_trip_with_currency(text,text,date,date,text) from public,anon;
grant execute on function public.create_trip_with_currency(text,text,date,date,text) to authenticated;

