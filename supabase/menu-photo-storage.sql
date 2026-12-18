-- ASIL AL TAWOOK product photo storage
-- Run once in the Supabase SQL Editor for project obrlkmqqpsptpbexpktl.
-- Images are public for customer menu display; only authenticated restaurant admins can upload/change/delete them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins upload menu photos" on storage.objects;
create policy "Admins upload menu photos"
on storage.objects for insert to authenticated
with check (bucket_id = 'menu-photos' and public.is_restaurant_admin());

drop policy if exists "Admins update menu photos" on storage.objects;
create policy "Admins update menu photos"
on storage.objects for update to authenticated
using (bucket_id = 'menu-photos' and public.is_restaurant_admin())
with check (bucket_id = 'menu-photos' and public.is_restaurant_admin());

drop policy if exists "Admins delete menu photos" on storage.objects;
create policy "Admins delete menu photos"
on storage.objects for delete to authenticated
using (bucket_id = 'menu-photos' and public.is_restaurant_admin());
