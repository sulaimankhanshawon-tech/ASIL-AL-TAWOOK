-- Separate four-digit PINs for waiter, cashier and kitchen staff.
create table if not exists public.staff_role_access (
  role text primary key check (role in ('waiter','cashier','kitchen')),
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.staff_role_access enable row level security;
revoke all on public.staff_role_access from public, anon, authenticated;

create or replace function public.admin_set_staff_pin(p_role text, p_pin text)
returns boolean language plpgsql security definer set search_path=public,extensions as $$
begin
  if auth.uid() is null or not public.is_restaurant_admin() then raise exception 'Administrator access required'; end if;
  if p_role not in ('waiter','cashier','kitchen') then raise exception 'Invalid staff role'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PIN must contain exactly four digits'; end if;
  insert into public.staff_role_access(role,pin_hash,failed_attempts,locked_until,updated_at)
  values(p_role,extensions.crypt(p_pin,extensions.gen_salt('bf')),0,null,now())
  on conflict(role) do update set pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null,updated_at=now();
  return true;
end; $$;

create or replace function public.staff_check_pin(p_role text, p_pin text)
returns boolean language plpgsql security definer set search_path=public,extensions as $$
declare s public.staff_role_access%rowtype;
begin
  if p_role not in ('waiter','cashier','kitchen') or p_pin !~ '^[0-9]{4}$' then return false; end if;
  select * into s from public.staff_role_access where role=p_role for update;
  if not found or (s.locked_until is not null and s.locked_until > now()) then return false; end if;
  if extensions.crypt(p_pin,s.pin_hash)=s.pin_hash then
    update public.staff_role_access set failed_attempts=0,locked_until=null,updated_at=now() where role=p_role;
    return true;
  end if;
  update public.staff_role_access set failed_attempts=failed_attempts+1,
    locked_until=case when failed_attempts+1>=5 then now()+interval '15 minutes' else null end,
    updated_at=now() where role=p_role;
  return false;
end; $$;

create or replace function public.waiter_check_pin(p_pin text)
returns boolean language sql security definer set search_path=public as $$
  select public.staff_check_pin('waiter',p_pin);
$$;
revoke all on function public.admin_set_staff_pin(text,text) from public,anon;
grant execute on function public.admin_set_staff_pin(text,text) to authenticated;
revoke all on function public.staff_check_pin(text,text) from public;
grant execute on function public.staff_check_pin(text,text) to anon,authenticated;
revoke all on function public.waiter_check_pin(text) from public;
grant execute on function public.waiter_check_pin(text) to anon,authenticated;
