-- Link promotions to menu items (or leave NULL for a general menu-wide offer).
alter table public.restaurant_marketing_offers
  add column if not exists menu_item_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'restaurant_marketing_offers_menu_item_id_fkey'
      and conrelid = 'public.restaurant_marketing_offers'::regclass
  ) then
    alter table public.restaurant_marketing_offers
      add constraint restaurant_marketing_offers_menu_item_id_fkey
      foreign key (menu_item_id) references public.menu_items(id) on delete set null;
  end if;
end $$;

create index if not exists restaurant_marketing_offers_menu_item_idx
  on public.restaurant_marketing_offers(menu_item_id)
  where menu_item_id is not null;
