-- ASIL AL TAWOOK - independent restaurant ordering schema
-- Run this file in the SQL Editor of the ASIL AL TAWOOK Supabase project only.

create extension if not exists pgcrypto;

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_ar text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.menu_categories(id) on delete set null,
  name_en text not null,
  name_ar text not null,
  description_en text not null default '',
  description_ar text not null default '',
  price_sar numeric(10,2) not null check (price_sar >= 0),
  image_url text,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.restaurant_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  order_type text not null check (order_type in ('dine_in','pickup')),
  table_number text,
  customer_name text,
  customer_phone text not null,
  notes text not null default '',
  status text not null default 'received'
    check (status in ('received','accepted','preparing','ready','completed','cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','paid','refunded')),
  subtotal_sar numeric(10,2) not null default 0 check (subtotal_sar >= 0),
  total_sar numeric(10,2) not null default 0 check (total_sar >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.restaurant_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.restaurant_orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  item_name_en text not null,
  item_name_ar text not null,
  unit_price_sar numeric(10,2) not null check (unit_price_sar >= 0),
  quantity integer not null check (quantity between 1 and 50),
  line_total_sar numeric(10,2) not null check (line_total_sar >= 0)
);

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.restaurant_orders enable row level security;
alter table public.restaurant_order_items enable row level security;

drop policy if exists "Public can read active categories" on public.menu_categories;
create policy "Public can read active categories"
on public.menu_categories for select to anon, authenticated
using (is_active = true);

drop policy if exists "Public can read available menu items" on public.menu_items;
create policy "Public can read available menu items"
on public.menu_items for select to anon, authenticated
using (is_available = true);

-- Orders are created only through place_restaurant_order(), which validates
-- product availability and calculates prices inside the database.
revoke all on public.restaurant_orders from anon, authenticated;
revoke all on public.restaurant_order_items from anon, authenticated;

create or replace function public.place_restaurant_order(
  p_order_type text,
  p_customer_phone text,
  p_items jsonb,
  p_table_number text default null,
  p_customer_name text default null,
  p_notes text default ''
)
returns table(order_id uuid, order_number bigint, total_sar numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_number bigint;
  v_total numeric(10,2) := 0;
  v_item jsonb;
  v_product public.menu_items%rowtype;
  v_qty integer;
begin
  if p_order_type not in ('dine_in','pickup') then
    raise exception 'Invalid order type';
  end if;
  if length(regexp_replace(coalesce(p_customer_phone,''), '\\D', '', 'g')) < 9 then
    raise exception 'A valid customer phone number is required';
  end if;
  if p_order_type = 'dine_in' and coalesce(trim(p_table_number),'') = '' then
    raise exception 'Table number is required for dine-in orders';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 50 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    if not found then raise exception 'A selected menu item is unavailable'; end if;
    v_total := v_total + (v_product.price_sar * v_qty);
  end loop;

  insert into public.restaurant_orders(
    order_type, table_number, customer_name, customer_phone, notes, subtotal_sar, total_sar
  ) values (
    p_order_type,
    case when p_order_type = 'dine_in' then trim(p_table_number) else null end,
    nullif(trim(coalesce(p_customer_name,'')), ''),
    regexp_replace(p_customer_phone, '\\s', '', 'g'),
    coalesce(p_notes,''),
    v_total,
    v_total
  ) returning id, restaurant_orders.order_number into v_order_id, v_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    insert into public.restaurant_order_items(
      order_id, menu_item_id, item_name_en, item_name_ar,
      unit_price_sar, quantity, line_total_sar
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar,
      v_product.price_sar, v_qty, v_product.price_sar * v_qty
    );
  end loop;

  return query select v_order_id, v_number, v_total;
end;
$$;

revoke all on function public.place_restaurant_order(text,text,jsonb,text,text,text) from public;
grant execute on function public.place_restaurant_order(text,text,jsonb,text,text,text) to anon, authenticated;
