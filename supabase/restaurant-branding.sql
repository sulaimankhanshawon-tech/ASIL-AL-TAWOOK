-- ASIL AL TAWOOK restaurant branding and profile settings
create table if not exists public.restaurant_branding (
  id boolean primary key default true check (id = true),
  restaurant_name_en text not null default 'ASIL AL TAWOOK',
  restaurant_name_ar text not null default 'أصيل الطاووق',
  tagline_en text not null default 'Flame-grilled, full of flavour, made fresh for you.',
  tagline_ar text not null default 'مشوي على اللهب، غني بالنكهة، ومحضّر طازجاً لك.',
  phone text not null default '0533276688',
  address_en text not null default 'Jeddah, Saudi Arabia',
  address_ar text not null default 'جدة، المملكة العربية السعودية',
  logo_url text,
  cover_url text,
  primary_color text not null default '#17452F',
  accent_color text not null default '#D4AF37',
  instagram_url text not null default 'https://www.instagram.com/asalaltawooq',
  tiktok_url text not null default 'https://www.tiktok.com/@asil.al.tawooq',
  maps_url text not null default 'https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6',
  review_url text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.restaurant_branding(id) values(true) on conflict(id) do nothing;
alter table public.restaurant_branding enable row level security;
drop policy if exists "Public can read restaurant branding" on public.restaurant_branding;
create policy "Public can read restaurant branding" on public.restaurant_branding for select to anon, authenticated using (true);
drop policy if exists "Admins can update restaurant branding" on public.restaurant_branding;
create policy "Admins can update restaurant branding" on public.restaurant_branding for update to authenticated using (public.is_restaurant_admin()) with check (public.is_restaurant_admin());
drop policy if exists "Admins can insert restaurant branding" on public.restaurant_branding;
create policy "Admins can insert restaurant branding" on public.restaurant_branding for insert to authenticated with check (public.is_restaurant_admin());
grant select on public.restaurant_branding to anon, authenticated;
grant update, insert on public.restaurant_branding to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('restaurant-branding','restaurant-branding',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view restaurant branding assets" on storage.objects;
create policy "Public can view restaurant branding assets" on storage.objects for select to public using(bucket_id='restaurant-branding');
drop policy if exists "Admins can upload restaurant branding assets" on storage.objects;
create policy "Admins can upload restaurant branding assets" on storage.objects for insert to authenticated with check(bucket_id='restaurant-branding' and public.is_restaurant_admin());
drop policy if exists "Admins can update restaurant branding assets" on storage.objects;
create policy "Admins can update restaurant branding assets" on storage.objects for update to authenticated using(bucket_id='restaurant-branding' and public.is_restaurant_admin()) with check(bucket_id='restaurant-branding' and public.is_restaurant_admin());
drop policy if exists "Admins can delete restaurant branding assets" on storage.objects;
create policy "Admins can delete restaurant branding assets" on storage.objects for delete to authenticated using(bucket_id='restaurant-branding' and public.is_restaurant_admin());
