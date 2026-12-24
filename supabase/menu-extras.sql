-- ASIL AL TAWOOK: configurable whole-menu and item-specific extras.
-- Run once in Supabase SQL Editor after the existing WhatsApp discount migration.

create table if not exists public.restaurant_extra_groups (
  id uuid primary key default gen_random_uuid(),
  title_en text not null,
  title_ar text not null,
  scope text not null default 'whole_menu' check (scope in ('whole_menu','menu_item')),
  menu_item_id uuid references public.menu_items(id) on delete cascade,
  selection_mode text not null default 'multiple' check (selection_mode in ('single','multiple')),
  min_select integer not null default 0 check (min_select >= 0),
  max_select integer not null default 10 check (max_select >= 1),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint restaurant_extra_groups_scope_item_check
    check ((scope = 'whole_menu' and menu_item_id is null) or (scope = 'menu_item' and menu_item_id is not null)),
  constraint restaurant_extra_groups_selection_limit_check
    check (min_select <= max_select)
);
create table if not exists public.restaurant_extra_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.restaurant_extra_groups(id) on delete cascade,
  name_en text not null,
  name_ar text not null,
  price_sar numeric(10,2) not null default 0 check (price_sar >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists restaurant_extra_groups_active_idx
  on public.restaurant_extra_groups(is_active, scope, menu_item_id, sort_order);
create index if not exists restaurant_extra_options_group_idx
  on public.restaurant_extra_options(group_id, is_active, sort_order);

alter table public.restaurant_extra_groups enable row level security;
alter table public.restaurant_extra_options enable row level security;
revoke all on public.restaurant_extra_groups from anon, authenticated;
revoke all on public.restaurant_extra_options from anon, authenticated;
grant select on public.restaurant_extra_groups, public.restaurant_extra_options to anon, authenticated;
grant insert, update, delete on public.restaurant_extra_groups, public.restaurant_extra_options to authenticated;
drop policy if exists "Public can read active extra groups" on public.restaurant_extra_groups;
create policy "Public can read active extra groups" on public.restaurant_extra_groups
  for select to anon, authenticated using (is_active = true);
drop policy if exists "Admins manage extra groups" on public.restaurant_extra_groups;
create policy "Admins manage extra groups" on public.restaurant_extra_groups
  for all to authenticated using (public.is_restaurant_admin()) with check (public.is_restaurant_admin());
drop policy if exists "Public can read active extra options" on public.restaurant_extra_options;
create policy "Public can read active extra options" on public.restaurant_extra_options
  for select to anon, authenticated using (
    is_active = true and exists (
      select 1 from public.restaurant_extra_groups g
      where g.id = group_id and g.is_active = true
    )
  );
drop policy if exists "Admins manage extra options" on public.restaurant_extra_options;
create policy "Admins manage extra options" on public.restaurant_extra_options
  for all to authenticated using (public.is_restaurant_admin()) with check (public.is_restaurant_admin());

create table if not exists public.restaurant_order_item_extras (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.restaurant_order_items(id) on delete cascade,
  option_id uuid references public.restaurant_extra_options(id) on delete set null,
  group_title_en text not null,
  group_title_ar text not null,
  extra_name_en text not null,
  extra_name_ar text not null,
  unit_price_sar numeric(10,2) not null,
  quantity integer not null default 1 check (quantity between 1 and 50),
  line_total_sar numeric(10,2) not null,
  created_at timestamptz not null default now()
);
create index if not exists restaurant_order_item_extras_order_item_idx
  on public.restaurant_order_item_extras(order_item_id);
alter table public.restaurant_order_item_extras enable row level security;
revoke all on public.restaurant_order_item_extras from anon, authenticated;
grant select on public.restaurant_order_item_extras to authenticated;
drop policy if exists "Admins read order item extras" on public.restaurant_order_item_extras;
create policy "Admins read order item extras" on public.restaurant_order_item_extras
  for select to authenticated using (public.is_restaurant_admin());

-- Snapshot selected extras and enforce their group limits in the database.
drop function if exists public.place_restaurant_order(text,text,jsonb,text,text,text,boolean);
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
language plpgsql security definer set search_path = public
as $$
declare
  v_order_id uuid;
  v_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount_total numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_item jsonb;
  v_extra jsonb;
  v_product public.menu_items%rowtype;
  v_option public.restaurant_extra_options%rowtype;
  v_group public.restaurant_extra_groups%rowtype;
  v_order_item_id uuid;
  v_qty integer;
  v_extra_qty integer;
  v_discount_percent numeric(5,2);
  v_original_line numeric(10,2);
  v_discount_line numeric(10,2);
  v_extra_total numeric(10,2);
  v_final_line numeric(10,2);
  v_selected_count integer;
  v_group_selected integer;
  v_selected_ids uuid[];
begin
  if p_order_type not in ('dine_in','pickup') then raise exception 'Invalid order type'; end if;
  if length(regexp_replace(coalesce(p_customer_phone,''), '\D', '', 'g')) < 9 then raise exception 'A valid customer phone number is required'; end if;
  if p_order_type = 'dine_in' and coalesce(trim(p_table_number),'') = '' then raise exception 'Table number is required for dine-in orders'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Order must contain at least one item'; end if;

  -- Validate menu items, extras and required group selections before creating an order.
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 50 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.menu_items where id = (v_item->>'menu_item_id')::uuid and is_available = true;
    if not found then raise exception 'A selected menu item is unavailable'; end if;
    v_subtotal := v_subtotal + (v_product.price_sar * v_qty);
    v_selected_ids := array[]::uuid[];
    for v_extra in select value from jsonb_array_elements(coalesce(v_item->'extras','[]'::jsonb)) loop
      v_extra_qty := coalesce((v_extra->>'quantity')::integer,1);
      if v_extra_qty < 1 or v_extra_qty > 50 then raise exception 'Invalid extra quantity'; end if;
      select o.* into v_option from public.restaurant_extra_options o
      join public.restaurant_extra_groups g on g.id=o.group_id
      where o.id=(v_extra->>'option_id')::uuid and o.is_active=true and g.is_active=true
        and (g.scope='whole_menu' or (g.scope='menu_item' and g.menu_item_id=v_product.id));
      if not found then raise exception 'A selected extra is unavailable for this item'; end if;
      v_selected_ids := array_append(v_selected_ids,v_option.id);
      v_subtotal := v_subtotal + (v_option.price_sar * v_extra_qty * v_qty);
    end loop;
    if cardinality(v_selected_ids) <> (select count(distinct x) from unnest(v_selected_ids) x) then
      raise exception 'Duplicate extra selection';
    end if;
    for v_group in
      select g.* from public.restaurant_extra_groups g
      where g.is_active=true and (g.scope='whole_menu' or (g.scope='menu_item' and g.menu_item_id=v_product.id))
    loop
      select count(*) into v_group_selected
      from public.restaurant_extra_options o
      where o.group_id=v_group.id and o.id=any(v_selected_ids);
      if v_group_selected < v_group.min_select or v_group_selected > v_group.max_select then
        raise exception 'Please review selections for %', v_group.title_en;
      end if;
      if v_group.selection_mode='single' and v_group_selected > 1 then
        raise exception 'Only one option can be selected for %', v_group.title_en;
      end if;
    end loop;
  end loop;

  insert into public.customer_marketing_contacts (
    phone_digits, phone_display, whatsapp_marketing_opt_in, whatsapp_consent_at, whatsapp_opt_out_at
  ) values (
    regexp_replace(coalesce(p_customer_phone,''), '[^0-9]', '', 'g'), p_customer_phone,
    coalesce(p_whatsapp_marketing_opt_in,false),
    case when coalesce(p_whatsapp_marketing_opt_in,false) then now() else null end,
    case when not coalesce(p_whatsapp_marketing_opt_in,false) then now() else null end
  )
  on conflict (phone_digits) do update set
    phone_display=excluded.phone_display,
    whatsapp_marketing_opt_in=excluded.whatsapp_marketing_opt_in,
    whatsapp_consent_at=case when excluded.whatsapp_marketing_opt_in then now() else customer_marketing_contacts.whatsapp_consent_at end,
    whatsapp_opt_out_at=case when not excluded.whatsapp_marketing_opt_in then now() else null end,
    updated_at=now();

  insert into public.restaurant_orders(order_type,table_number,customer_name,customer_phone,notes,subtotal_sar,discount_sar,total_sar)
  values (p_order_type,case when p_order_type='dine_in' then trim(p_table_number) else null end,
    nullif(trim(coalesce(p_customer_name,'')),''),regexp_replace(p_customer_phone,'\s','','g'),
    coalesce(p_notes,''),v_subtotal,0,v_subtotal)
  returning id, restaurant_orders.order_number into v_order_id,v_number;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.menu_items where id=(v_item->>'menu_item_id')::uuid and is_available=true;
    select coalesce(max(o.discount_percent),0) into v_discount_percent
    from public.restaurant_marketing_offers o
    where o.is_published=true and o.starts_at<=now() and (o.ends_at is null or o.ends_at>now())
      and o.discount_percent>0 and coalesce(p_whatsapp_marketing_opt_in,false)=true
      and (o.discount_scope='whole_menu' or (o.discount_scope='menu_item' and o.menu_item_id=v_product.id));
    v_original_line := round(v_product.price_sar*v_qty,2);
    v_discount_line := round(v_original_line*v_discount_percent/100,2);
    v_extra_total := 0;
    for v_extra in select value from jsonb_array_elements(coalesce(v_item->'extras','[]'::jsonb)) loop
      v_extra_qty := coalesce((v_extra->>'quantity')::integer,1);
      select o.* into v_option from public.restaurant_extra_options o
      join public.restaurant_extra_groups g on g.id=o.group_id
      where o.id=(v_extra->>'option_id')::uuid and o.is_active=true and g.is_active=true
        and (g.scope='whole_menu' or (g.scope='menu_item' and g.menu_item_id=v_product.id));
      v_extra_total := v_extra_total + (v_option.price_sar*v_extra_qty*v_qty);
    end loop;
    v_final_line := v_original_line-v_discount_line+v_extra_total;
    insert into public.restaurant_order_items(order_id,menu_item_id,item_name_en,item_name_ar,
      unit_price_sar,original_unit_price_sar,discount_percent,discount_sar,quantity,line_total_sar)
    values (v_order_id,v_product.id,v_product.name_en,v_product.name_ar,
      case when v_qty>0 then round((v_final_line-v_extra_total)/v_qty,2) else v_product.price_sar end,
      v_product.price_sar,v_discount_percent,v_discount_line,v_qty,v_final_line)
    returning id into v_order_item_id;

    for v_extra in select value from jsonb_array_elements(coalesce(v_item->'extras','[]'::jsonb)) loop
      v_extra_qty := coalesce((v_extra->>'quantity')::integer,1);
      select o.* into v_option from public.restaurant_extra_options o
      join public.restaurant_extra_groups g on g.id=o.group_id
      where o.id=(v_extra->>'option_id')::uuid and o.is_active=true and g.is_active=true
        and (g.scope='whole_menu' or (g.scope='menu_item' and g.menu_item_id=v_product.id));
      select g.* into v_group from public.restaurant_extra_groups g where g.id=v_option.group_id;
      insert into public.restaurant_order_item_extras(order_item_id,option_id,group_title_en,group_title_ar,
        extra_name_en,extra_name_ar,unit_price_sar,quantity,line_total_sar)
      values (v_order_item_id,v_option.id,v_group.title_en,v_group.title_ar,
        v_option.name_en,v_option.name_ar,v_option.price_sar,v_extra_qty,v_option.price_sar*v_extra_qty*v_qty);
    end loop;
    v_discount_total := v_discount_total+v_discount_line;
  end loop;

  v_total := v_subtotal-v_discount_total;
  update public.restaurant_orders set discount_sar=v_discount_total,total_sar=v_total where id=v_order_id;
  return query select v_order_id,v_number,v_total;
end;
$$;
revoke all on function public.place_restaurant_order(text,text,jsonb,text,text,text,boolean) from public;
grant execute on function public.place_restaurant_order(text,text,jsonb,text,text,text,boolean) to anon, authenticated;
