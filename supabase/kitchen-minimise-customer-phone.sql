-- Kitchen display does not need customer phone numbers; minimise staff-visible personal data.
create or replace function public.staff_kitchen_get_orders(p_token text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.staff_session_valid(p_token,'kitchen') then raise exception 'Valid kitchen session required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'order_number',o.order_number,'order_type',o.order_type,
 'table_number',o.table_number,'customer_name',o.customer_name,'notes',o.notes,
 'status',o.status,'total_sar',o.total_sar,'created_at',o.created_at,
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'order_id',i.order_id,'item_name_en',i.item_name_en,
 'item_name_ar',i.item_name_ar,'quantity',i.quantity,
 'extras',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'order_item_id',x.order_item_id,'extra_name_en',x.extra_name_en,
 'extra_name_ar',x.extra_name_ar,'quantity',x.quantity,'line_total_sar',x.line_total_sar))
 from public.restaurant_order_item_extras x where x.order_item_id=i.id),'[]'::jsonb)))
 from public.restaurant_order_items i where i.order_id=o.id),'[]'::jsonb)
 ) order by o.created_at),'[]'::jsonb) into result
 from public.restaurant_orders o where o.status not in ('completed','cancelled') and o.created_at>=now()-interval '36 hours';
 return result;
end; $$;
