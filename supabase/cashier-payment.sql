-- ASIL AL TAWOOK: secure cashier payment confirmation
-- Run once in the ASIL AL TAWOOK Supabase SQL Editor.

create or replace function public.cashier_confirm_payment(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment_status text;
  v_order_status text;
begin
  if not public.is_restaurant_admin() then
    raise exception 'Not authorised';
  end if;

  select payment_status, status
    into v_payment_status, v_order_status
  from public.restaurant_orders
  where id = p_order_id
  for update;

  if not found then raise exception 'Order not found'; end if;
  if v_order_status = 'cancelled' then raise exception 'Cannot take payment for a cancelled order'; end if;
  if v_payment_status = 'paid' then return true; end if;
  if v_payment_status <> 'unpaid' then raise exception 'This order cannot be marked as paid'; end if;

  update public.restaurant_orders
  set payment_status = 'paid'
  where id = p_order_id;

  return true;
end;
$$;

revoke all on function public.cashier_confirm_payment(uuid) from public, anon;
grant execute on function public.cashier_confirm_payment(uuid) to authenticated;
