-- ASIL AL TAWOOK: secure administrator access
-- Run in the ASIL AL TAWOOK Supabase SQL Editor.
-- After running, add your Auth user using the INSERT statement at the bottom.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

create or replace function public.is_restaurant_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_restaurant_admin() from public;
grant execute on function public.is_restaurant_admin() to authenticated;

drop policy if exists "Admins can read all menu categories" on public.menu_categories;
create policy "Admins can read all menu categories"
on public.menu_categories for select to authenticated
using (public.is_restaurant_admin());

drop policy if exists "Admins can manage menu categories" on public.menu_categories;
create policy "Admins can manage menu categories"
on public.menu_categories for all to authenticated
using (public.is_restaurant_admin())
with check (public.is_restaurant_admin());

drop policy if exists "Admins can read all menu items" on public.menu_items;
create policy "Admins can read all menu items"
on public.menu_items for select to authenticated
using (public.is_restaurant_admin());

drop policy if exists "Admins can manage menu items" on public.menu_items;
create policy "Admins can manage menu items"
on public.menu_items for all to authenticated
using (public.is_restaurant_admin())
with check (public.is_restaurant_admin());

-- IMPORTANT: Replace the email below with the exact email used in Supabase
-- Authentication -> Users, then run this INSERT separately.
-- insert into public.admin_users (user_id)
-- select id from auth.users where lower(email) = lower('YOUR_ADMIN_EMAIL')
-- on conflict (user_id) do nothing;
