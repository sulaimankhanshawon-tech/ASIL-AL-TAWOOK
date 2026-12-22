-- Persist the restaurant's configured table count for QR cards and the waiter dashboard.
create table if not exists public.restaurant_table_settings (
  id boolean primary key default true check (id = true),
  table_count integer not null default 4 check (table_count between 1 and 100),
  updated_at timestamptz not null default now()
);
insert into public.restaurant_table_settings (id, table_count)
values (true, 4)
on conflict (id) do nothing;

alter table public.restaurant_table_settings enable row level security;
revoke all on public.restaurant_table_settings from anon, authenticated;
drop policy if exists "Public can read table count" on public.restaurant_table_settings;
create policy "Public can read table count" on public.restaurant_table_settings
  for select to anon, authenticated using (true);
drop policy if exists "Admins manage table count" on public.restaurant_table_settings;
create policy "Admins manage table count" on public.restaurant_table_settings
  for all to authenticated
  using (public.is_restaurant_admin())
  with check (public.is_restaurant_admin());
grant select on public.restaurant_table_settings to anon, authenticated;
grant insert, update, delete on public.restaurant_table_settings to authenticated;
