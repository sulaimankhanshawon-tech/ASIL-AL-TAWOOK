-- ASIL AL TAWOOK: four-digit PIN protection for waiter access.
-- PIN hashes are stored server-side. Five failed attempts lock access for 15 minutes.
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.waiter_access_security (
  id boolean primary key default true check (id),
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.waiter_access_security enable row level security;
revoke all on public.waiter_access_security from anon, authenticated, public;

create or replace function public.admin_set_waiter_pin(p_pin text)
returns boolean language plpgsql security definer set search_path=public, extensions as $$
begin
  if auth.uid() is null or not public.is_restaurant_admin() then raise exception 'Administrator access required'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PIN must contain exactly four digits'; end if;
  insert into public.waiter_access_security(id,pin_hash,failed_attempts,locked_until,updated_at)
  values(true,extensions.crypt(p_pin,extensions.gen_salt('bf')),0,null,now())
  on conflict(id) do update set pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null,updated_at=now();
  return true;
end; $$;

create or replace function public.waiter_check_pin(p_pin text)
returns boolean language plpgsql security definer set search_path=public, extensions as $$
declare s public.waiter_access_security%rowtype;
begin
  if p_pin !~ '^[0-9]{4}$' then return false; end if;
  select * into s from public.waiter_access_security where id=true for update;
  if not found or (s.locked_until is not null and s.locked_until > now()) then return false; end if;
  if extensions.crypt(p_pin,s.pin_hash)=s.pin_hash then
    update public.waiter_access_security set failed_attempts=0,locked_until=null,updated_at=now() where id=true;
    return true;
  end if;
  update public.waiter_access_security set failed_attempts=failed_attempts+1,
    locked_until=case when failed_attempts+1>=5 then now()+interval '15 minutes' else null end,
    updated_at=now() where id=true;
  return false;
end; $$;

alter function public.waiter_get_active_orders() rename to waiter_get_active_orders_unprotected;
alter function public.waiter_create_order(text,jsonb,text,text) rename to waiter_create_order_unprotected;
alter function public.waiter_add_items(uuid,jsonb) rename to waiter_add_items_unprotected;
alter function public.waiter_mark_order_served(uuid) rename to waiter_mark_order_served_unprotected;
alter function public.waiter_request_bill(uuid) rename to waiter_request_bill_unprotected;
revoke all on function public.waiter_get_active_orders_unprotected() from public,anon,authenticated;
revoke all on function public.waiter_create_order_unprotected(text,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.waiter_add_items_unprotected(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.waiter_mark_order_served_unprotected(uuid) from public,anon,authenticated;
revoke all on function public.waiter_request_bill_unprotected(uuid) from public,anon,authenticated;

create or replace function public.waiter_get_active_orders(p_pin text)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if not public.waiter_check_pin(p_pin) then raise exception 'Incorrect PIN or access temporarily locked'; end if;
 return public.waiter_get_active_orders_unprotected();
end; $$;
create or replace function public.waiter_create_order(p_table_number text,p_items jsonb,p_customer_name text,p_notes text,p_pin text)
returns table(order_id uuid,order_number bigint,total_sar numeric)
language plpgsql security definer set search_path=public as $$
begin
 if not public.waiter_check_pin(p_pin) then raise exception 'Incorrect PIN or access temporarily locked'; end if;
 return query select * from public.waiter_create_order_unprotected(p_table_number,p_items,p_customer_name,p_notes);
end; $$;
create or replace function public.waiter_add_items(p_order_id uuid,p_items jsonb,p_pin text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 if not public.waiter_check_pin(p_pin) then raise exception 'Incorrect PIN or access temporarily locked'; end if;
 return public.waiter_add_items_unprotected(p_order_id,p_items);
end; $$;
create or replace function public.waiter_mark_order_served(p_order_id uuid,p_pin text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 if not public.waiter_check_pin(p_pin) then raise exception 'Incorrect PIN or access temporarily locked'; end if;
 return public.waiter_mark_order_served_unprotected(p_order_id);
end; $$;
create or replace function public.waiter_request_bill(p_order_id uuid,p_pin text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 if not public.waiter_check_pin(p_pin) then raise exception 'Incorrect PIN or access temporarily locked'; end if;
 return public.waiter_request_bill_unprotected(p_order_id);
end; $$;

revoke all on function public.admin_set_waiter_pin(text) from public,anon;
grant execute on function public.admin_set_waiter_pin(text) to authenticated;
revoke all on function public.waiter_check_pin(text) from public,anon,authenticated;
grant execute on function public.waiter_check_pin(text) to anon,authenticated;
revoke all on function public.waiter_get_active_orders(text) from public;
revoke all on function public.waiter_create_order(text,jsonb,text,text,text) from public;
revoke all on function public.waiter_add_items(uuid,jsonb,text) from public;
revoke all on function public.waiter_mark_order_served(uuid,text) from public;
revoke all on function public.waiter_request_bill(uuid,text) from public;
grant execute on function public.waiter_get_active_orders(text) to anon,authenticated;
grant execute on function public.waiter_create_order(text,jsonb,text,text,text) to anon,authenticated;
grant execute on function public.waiter_add_items(uuid,jsonb,text) to anon,authenticated;
grant execute on function public.waiter_mark_order_served(uuid,text) to anon,authenticated;
grant execute on function public.waiter_request_bill(uuid,text) to anon,authenticated;
