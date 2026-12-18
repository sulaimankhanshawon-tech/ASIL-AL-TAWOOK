-- Customer order tracking: customers can see only an order matching its number and phone.
create or replace function public.track_restaurant_order(
  p_order_number bigint,
  p_customer_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_order_number is null or p_order_number < 1
     or length(regexp_replace(coalesce(p_customer_phone,''), '[^0-9]', '', 'g')) < 9 then
    return null;
  end if;

  select jsonb_build_object(
    'order_number', o.order_number,
    'order_type', o.order_type,
    'table_number', o.table_number,
    'status', o.status,
    'payment_status', o.payment_status,
    'total_sar', o.total_sar,
    'created_at', o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name_en', i.item_name_en,
        'name_ar', i.item_name_ar,
        'quantity', i.quantity
      ) order by i.id)
      from public.restaurant_order_items i
      where i.order_id = o.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.restaurant_orders o
  where o.order_number = p_order_number
    and regexp_replace(coalesce(o.customer_phone,''), '[^0-9]', '', 'g')
      = regexp_replace(coalesce(p_customer_phone,''), '[^0-9]', '', 'g');

  return v_result;
end;
$$;

revoke all on function public.track_restaurant_order(bigint,text) from public;
grant execute on function public.track_restaurant_order(bigint,text) to anon, authenticated;
