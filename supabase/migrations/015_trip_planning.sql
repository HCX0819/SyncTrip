create or replace function public.create_owned_trip(p_name text,p_destination text,p_start date,p_end date)
returns uuid language plpgsql security invoker set search_path = public,pg_temp as $$
declare tid uuid;
begin
 if auth.uid() is null or nullif(trim(p_name),'') is null or nullif(trim(p_destination),'') is null or p_end<p_start then
   raise exception 'Check trip name, destination and dates';
 end if;
 insert into public.trips(name,destination,start_date,end_date,created_by)
 values(trim(p_name),trim(p_destination),p_start,p_end,auth.uid()) returning id into tid;
 insert into public.trip_members(trip_id,user_id,role) values(tid,auth.uid(),'owner');
 return tid;
end $$;
revoke all on function public.create_owned_trip(text,text,date,date) from public,anon;
grant execute on function public.create_owned_trip(text,text,date,date) to authenticated;

-- Only the bearer of a current invite can see these two fields.
create or replace function public.preview_invitation(p_token text)
returns table(name text,destination text) language sql stable security definer set search_path='' as $$
 select t.name,t.destination from public.trips t where length(p_token)>=32 and t.invite_token=p_token
$$;
revoke all on function public.preview_invitation(text) from public;
grant execute on function public.preview_invitation(text) to anon,authenticated;
alter table public.expenses add column if not exists original_currency text, add column if not exists original_amount numeric, add column if not exists conversion_rate numeric;
create or replace function public.save_converted_expense(
 p_trip_id uuid,p_expense_id uuid,p_description text,p_amount_cents bigint,p_paid_by uuid,p_spent_on date,p_category text,p_place_id uuid,p_is_settlement boolean,p_shares jsonb,p_currency text,p_original numeric,p_rate numeric
) returns uuid language plpgsql security definer set search_path='' as $$
declare eid uuid;
begin
 if p_currency is not null and (p_currency !~ '^[A-Z]{3}$' or coalesce(p_rate,0)<=0 or coalesce(p_original,0)<=0 or p_is_settlement) then raise exception 'Invalid conversion'; end if;
 eid:=public.save_expense(p_trip_id,p_expense_id,p_description,p_amount_cents,p_paid_by,p_spent_on,p_category,p_place_id,p_is_settlement,p_shares);
 update public.expenses set original_currency=p_currency,original_amount=p_original,conversion_rate=p_rate where id=eid and trip_id=p_trip_id;
 return eid;
end $$;
revoke all on function public.save_converted_expense(uuid,uuid,text,bigint,uuid,date,text,uuid,boolean,jsonb,text,numeric,numeric) from public,anon;
grant execute on function public.save_converted_expense(uuid,uuid,text,bigint,uuid,date,text,uuid,boolean,jsonb,text,numeric,numeric) to authenticated;

create table if not exists public.trip_push (
 user_id uuid references auth.users on delete cascade default auth.uid(),
 trip_id uuid references public.trips on delete cascade,
 endpoint text not null, subscription jsonb not null,
 primary key(user_id,trip_id,endpoint)
);
alter table public.trip_push enable row level security;
create policy "Own trip alerts" on public.trip_push for all to authenticated
 using (user_id=auth.uid()) with check (user_id=auth.uid() and public.is_trip_member(trip_id,auth.uid()) and endpoint=subscription->>'endpoint');
