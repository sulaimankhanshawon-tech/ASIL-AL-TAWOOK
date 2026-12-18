-- ASIL AL TAWOOK: secure kitchen display access and order workflow
-- Run once in the SQL Editor of the ASIL AL TAWOOK Supabase project.

-- Only authorised restaurant administrators can read orders and their items.
drop policy if exists "Admins can read restaurant orders" on public.restaurant_orders;
create policy "Admins can read restaurant orders"
on public.restaurant_orders for select to authenticated
using (public.is_restaurant_admin());

drop policy if exists "Admins can read restaurant order items" on public.restaurant_order_items;
create policy "Admins can read restaurant order items"
on public.restaurant_order_items for select to authenticated
using (public.is_restaurant_admin());

grant select on public.restaurant_orders to authenticated;
grant select on public.restaurant_order_items to authenticated;

-- Status changes happen through this checked function; clients cannot update order rows directly.
create or replace function public.admin_update_order_status(p_order_id uuid, p_new_status text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_status text;
begin
  if not public.is_restaurant_admin() then
    raise exception 'Not authorised';
  end if;

  if p_new_status not in ('accepted','preparing','ready','completed','cancelled') then
    raise exception 'Invalid order status';
  end if;

  select status into v_current_status
  from public.restaurant_orders
  where id = p_order_id
  for update;

  if not found then raise exception 'Order not found'; end if;

  if not (
    (v_current_status = 'received' and p_new_status in ('accepted','cancelled')) or
    (v_current_status = 'accepted' and p_new_status in ('preparing','cancelled')) or
    (v_current_status = 'preparing' and p_new_status in ('ready','cancelled')) or
    (v_current_status = 'ready' and p_new_status = 'completed')
  ) then
    raise exception 'This order cannot move from % to %', v_current_status, p_new_status;
  end if;

  update public.restaurant_orders set status = p_new_status where id = p_order_id;
  return true;
end;
$$;

revoke all on function public.admin_update_order_status(uuid,text) from public, anon;
grant execute on function public.admin_update_order_status(uuid,text) to authenticated;

-- Enable live order updates without failing if the table is already published.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'restaurant_orders'
  ) then
    alter publication supabase_realtime add table public.restaurant_orders;
  end if;
end $$;
