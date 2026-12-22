-- ASIL AL TAWOOK - real percentage discounts for menu offers and checkout.
-- Run once in the Supabase SQL Editor for this restaurant project.

alter table public.restaurant_marketing_offers
  add column if not exists discount_scope text not null default 'announcement',
  add column if not exists discount_percent numeric(5,2) not null default 0;

alter table public.restaurant_marketing_offers
  drop constraint if exists restaurant_marketing_offers_discount_scope_check;
alter table public.restaurant_marketing_offers
  add constraint restaurant_marketing_offers_discount_scope_check
  check (discount_scope in ('announcement','menu_item','whole_menu'));

alter table public.restaurant_marketing_offers
  drop constraint if exists restaurant_marketing_offers_discount_percent_check;
alter table public.restaurant_marketing_offers
  add constraint restaurant_marketing_offers_discount_percent_check
  check (discount_percent >= 0 and discount_percent <= 100);

-- Preserve the original menu price and discount on every order line.
alter table public.restaurant_orders
  add column if not exists discount_sar numeric(10,2) not null default 0;
alter table public.restaurant_order_items
  add column if not exists original_unit_price_sar numeric(10,2),
  add column if not exists discount_percent numeric(5,2) not null default 0,
  add column if not exists discount_sar numeric(10,2) not null default 0;

update public.restaurant_order_items
set original_unit_price_sar = unit_price_sar
where original_unit_price_sar is null;
alter table public.restaurant_order_items
  alter column original_unit_price_sar set not null;

create index if not exists restaurant_offers_active_discount_idx
  on public.restaurant_marketing_offers(is_published, starts_at, ends_at, discount_scope, menu_item_id);

-- The database, not the browser, selects the active discount and calculates
-- every order line. Item-specific and whole-menu discounts never stack:
-- the highest eligible active percentage is used.
drop function if exists public.place_restaurant_order(text,text,jsonb,text,text,text);

create or replace function public.place_restaurant_order(
  p_order_type text,
  p_customer_phone text,
  p_items jsonb,
  p_table_number text default null,
  p_customer_name text default null,
  p_notes text default '',
  p_whatsapp_marketing_opt_in boolean default false
)
returns table(order_id uuid, order_number bigint, total_sar numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount_total numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_item jsonb;
  v_product public.menu_items%rowtype;
  v_qty integer;
  v_discount_percent numeric(5,2);
  v_original_line numeric(10,2);
  v_discount_line numeric(10,2);
  v_final_line numeric(10,2);
begin
  if p_order_type not in ('dine_in','pickup') then
    raise exception 'Invalid order type';
  end if;
  if length(regexp_replace(coalesce(p_customer_phone,''), '\D', '', 'g')) < 9 then
    raise exception 'A valid customer phone number is required';
  end if;
  if p_order_type = 'dine_in' and coalesce(trim(p_table_number),'') = '' then
    raise exception 'Table number is required for dine-in orders';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item';
  end if;

  -- Validate all items and calculate the original subtotal before creating an order.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 50 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    if not found then raise exception 'A selected menu item is unavailable'; end if;
    v_subtotal := v_subtotal + (v_product.price_sar * v_qty);
  end loop;

  -- Record the customer's explicit WhatsApp choice in the same transaction as the order.
  insert into public.customer_marketing_contacts (
    phone_digits, phone_display, whatsapp_marketing_opt_in,
    whatsapp_consent_at, whatsapp_opt_out_at
  ) values (
    regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'),
    p_customer_phone,
    coalesce(p_whatsapp_marketing_opt_in, false),
    case when coalesce(p_whatsapp_marketing_opt_in, false) then now() else null end,
    case when not coalesce(p_whatsapp_marketing_opt_in, false) then now() else null end
  )
  on conflict (phone_digits) do update set
    phone_display = excluded.phone_display,
    whatsapp_marketing_opt_in = excluded.whatsapp_marketing_opt_in,
    whatsapp_consent_at = case when excluded.whatsapp_marketing_opt_in then now()
      else customer_marketing_contacts.whatsapp_consent_at end,
    whatsapp_opt_out_at = case when not excluded.whatsapp_marketing_opt_in then now() else null end,
    updated_at = now();

  -- Calculate and persist the authoritative discounted total and order lines.
  insert into public.restaurant_orders(
    order_type, table_number, customer_name, customer_phone, notes,
    subtotal_sar, discount_sar, total_sar
  ) values (
    p_order_type,
    case when p_order_type = 'dine_in' then trim(p_table_number) else null end,
    nullif(trim(coalesce(p_customer_name,'')), ''),
    regexp_replace(p_customer_phone, '\s', '', 'g'),
    coalesce(p_notes,''),
    v_subtotal, 0, v_subtotal
  ) returning id, restaurant_orders.order_number into v_order_id, v_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;

    select coalesce(max(o.discount_percent), 0)
      into v_discount_percent
    from public.restaurant_marketing_offers o
    where o.is_published = true
      and o.starts_at <= now()
      and (o.ends_at is null or o.ends_at > now())
      and o.discount_percent > 0
      and coalesce(p_whatsapp_marketing_opt_in, false) = true
      and (
        o.discount_scope = 'whole_menu'
        or (o.discount_scope = 'menu_item' and o.menu_item_id = v_product.id)
      );

    v_original_line := round(v_product.price_sar * v_qty, 2);
    v_discount_line := round(v_original_line * v_discount_percent / 100, 2);
    v_final_line := v_original_line - v_discount_line;

    insert into public.restaurant_order_items(
      order_id, menu_item_id, item_name_en, item_name_ar,
      unit_price_sar, original_unit_price_sar, discount_percent,
      discount_sar, quantity, line_total_sar
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar,
      case when v_qty > 0 then round(v_final_line / v_qty, 2) else v_product.price_sar end,
      v_product.price_sar, v_discount_percent, v_discount_line,
      v_qty, v_final_line
    );

    v_discount_total := v_discount_total + v_discount_line;
  end loop;

  v_total := v_subtotal - v_discount_total;
  update public.restaurant_orders
    set discount_sar = v_discount_total, total_sar = v_total
    where id = v_order_id;

  return query select v_order_id, v_number, v_total;
end;
$$;

revoke all on function public.place_restaurant_order(text,text,jsonb,text,text,text,boolean) from public;
grant execute on function public.place_restaurant_order(text,text,jsonb,text,text,text,boolean) to anon, authenticated;
