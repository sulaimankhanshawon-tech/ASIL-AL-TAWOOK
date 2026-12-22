-- ASIL AL TAWOOK: public QR-based waiter dashboard workflow.
-- Anyone with the /waiter URL can use these functions. No login or token is required,
-- as explicitly requested by the restaurant owner. Do not expose this QR publicly.

create or replace function public.waiter_get_active_orders()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare result jsonb;
begin
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'table_number', o.table_number,
        'customer_name', o.customer_name,
        'notes', o.notes,
        'status', o.status,
        'payment_status', o.payment_status,
        'bill_requested_at', o.bill_requested_at,
        'subtotal_sar', o.subtotal_sar,
        'discount_sar', coalesce(o.discount_sar, 0),
        'total_sar', o.total_sar,
        'created_at', o.created_at,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', i.id,
            'item_name_en', i.item_name_en,
            'item_name_ar', i.item_name_ar,
            'quantity', i.quantity,
            'line_total_sar', i.line_total_sar
          ) order by i.item_name_en)
          from public.restaurant_order_items i
          where i.order_id = o.id
        ), '[]'::jsonb)
      ) order by o.created_at desc
    ), '[]'::jsonb
  )
  into result
  from public.restaurant_orders o
  where o.order_type = 'dine_in'
    and o.status not in ('completed', 'cancelled')
    and o.created_at >= now() - interval '36 hours';

  return result;
end;
$$;

create or replace function public.waiter_create_order(
  p_table_number text,
  p_items jsonb,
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
  if coalesce(trim(p_table_number), '') = '' or length(trim(p_table_number)) > 12 then
    raise exception 'A valid table number is required';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one menu item';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 50 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    if not found then raise exception 'A selected menu item is unavailable'; end if;
    v_total := v_total + v_product.price_sar * v_qty;
  end loop;

  insert into public.restaurant_orders(
    order_type, table_number, customer_name, customer_phone, notes,
    subtotal_sar, discount_sar, total_sar
  ) values (
    'dine_in', trim(p_table_number), nullif(trim(coalesce(p_customer_name, '')), ''),
    'WAITER', coalesce(p_notes, ''), v_total, 0, v_total
  ) returning id, restaurant_orders.order_number into v_order_id, v_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    insert into public.restaurant_order_items(
      order_id, menu_item_id, item_name_en, item_name_ar,
      unit_price_sar, original_unit_price_sar, discount_percent,
      discount_sar, quantity, line_total_sar
    ) values (
      v_order_id, v_product.id, v_product.name_en, v_product.name_ar,
      v_product.price_sar, v_product.price_sar, 0, 0,
      v_qty, v_product.price_sar * v_qty
    );
  end loop;

  return query select v_order_id, v_number, v_total;
end;
$$;

create or replace function public.waiter_add_items(
  p_order_id uuid,
  p_items jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.restaurant_orders%rowtype;
  v_item jsonb;
  v_product public.menu_items%rowtype;
  v_qty integer;
begin
  select * into v_order
  from public.restaurant_orders
  where id = p_order_id
  for update;

  if not found then raise exception 'Order not found'; end if;
  if v_order.order_type <> 'dine_in'
    or v_order.status in ('completed', 'cancelled')
    or v_order.payment_status <> 'unpaid' then
    raise exception 'This table order can no longer be changed';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one menu item';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 50 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.menu_items
      where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    if not found then raise exception 'A selected menu item is unavailable'; end if;
    insert into public.restaurant_order_items(
      order_id, menu_item_id, item_name_en, item_name_ar,
      unit_price_sar, original_unit_price_sar, discount_percent,
      discount_sar, quantity, line_total_sar
    ) values (
      p_order_id, v_product.id, v_product.name_en, v_product.name_ar,
      v_product.price_sar, v_product.price_sar, 0, 0,
      v_qty, v_product.price_sar * v_qty
    );
  end loop;

  update public.restaurant_orders o
  set subtotal_sar = totals.subtotal,
      discount_sar = totals.discount,
      total_sar = totals.total
  from (
    select
      coalesce(sum(coalesce(i.original_unit_price_sar, i.unit_price_sar) * i.quantity), 0) as subtotal,
      coalesce(sum(i.discount_sar), 0) as discount,
      coalesce(sum(i.line_total_sar), 0) as total
    from public.restaurant_order_items i
    where i.order_id = p_order_id
  ) totals
  where o.id = p_order_id;

  return true;
end;
$$;

alter table public.restaurant_orders
  add column if not exists bill_requested_at timestamptz;

create or replace function public.waiter_request_bill(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.restaurant_orders
  set bill_requested_at = coalesce(bill_requested_at, now())
  where id = p_order_id
    and order_type = 'dine_in'
    and payment_status = 'unpaid'
    and status not in ('completed', 'cancelled');
  if not found then raise exception 'This order cannot request a bill'; end if;
  return true;
end;
$$;

create or replace function public.waiter_mark_order_served(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare current_status text;
begin
  select status into current_status
  from public.restaurant_orders
  where id = p_order_id and order_type = 'dine_in'
  for update;
  if not found then raise exception 'Table order not found'; end if;
  if current_status = 'completed' then return true; end if;
  if current_status <> 'ready' then raise exception 'Only ready orders can be marked as served'; end if;
  update public.restaurant_orders set status = 'completed' where id = p_order_id;
  return true;
end;
$$;

revoke all on function public.waiter_get_active_orders() from public;
revoke all on function public.waiter_create_order(text,jsonb,text,text) from public;
revoke all on function public.waiter_add_items(uuid,jsonb) from public;
revoke all on function public.waiter_mark_order_served(uuid) from public;
revoke all on function public.waiter_request_bill(uuid) from public;
grant execute on function public.waiter_get_active_orders() to anon, authenticated;
grant execute on function public.waiter_create_order(text,jsonb,text,text) to anon, authenticated;
grant execute on function public.waiter_add_items(uuid,jsonb) to anon, authenticated;
grant execute on function public.waiter_mark_order_served(uuid) to anon, authenticated;
grant execute on function public.waiter_request_bill(uuid) to anon, authenticated;
