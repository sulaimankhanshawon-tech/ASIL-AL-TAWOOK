-- Add a dedicated image URL to each menu category.
alter table public.menu_categories add column if not exists image_url text;
