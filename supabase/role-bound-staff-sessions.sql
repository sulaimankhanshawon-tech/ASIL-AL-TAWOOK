-- Role-bound staff sessions for QR-only waiter, cashier and kitchen access.
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.staff_role_sessions (
 id uuid primary key default gen_random_uuid(),
 role text not null check (role in ('waiter','cashier','kitchen')),
 token_hash text not null unique,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.staff_role_sessions enable row level security;
revoke all on public.staff_role_sessions from public,anon,authenticated;

create or replace function public.staff_open_session(p_role text,p_pin text)
returns table(session_token text,expires_at timestamptz)
language plpgsql security definer set search_path=public,extensions as $$
declare v_token text; v_expiry timestamptz;
begin
 if p_role not in ('waiter','cashier','kitchen') then raise exception 'Invalid staff role'; end if;
 if not public.staff_check_pin(p_role,p_pin) then raise exception 'Incorrect PIN or access temporarily locked'; end if;
 v_token:=encode(extensions.gen_random_bytes(32),'hex'); v_expiry:=now()+interval '8 hours';
 insert into public.staff_role_sessions(role,token_hash,expires_at)
 values(p_role,encode(extensions.digest(v_token,'sha256'),'hex'),v_expiry);
 return query select v_token,v_expiry;
end; $$;
create or replace function public.staff_session_valid(p_token text,p_role text)
returns boolean language sql security definer set search_path=public,extensions as $$
 select exists(select 1 from public.staff_role_sessions s where s.role=p_role and s.revoked_at is null
 and s.expires_at>now() and s.token_hash=encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex'));
$$;
create or replace function public.staff_close_session(p_token text)
returns boolean language plpgsql security definer set search_path=public,extensions as $$
begin update public.staff_role_sessions set revoked_at=now()
 where token_hash=encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex') and revoked_at is null; return true; end; $$;

create or replace function public.staff_waiter_get_orders(p_token text)
returns jsonb language plpgsql security definer set search_path=public as $$
begin if not public.staff_session_valid(p_token,'waiter') then raise exception 'Valid waiter session required'; end if;
 return public.waiter_get_active_orders_unprotected(); end; $$;
create or replace function public.staff_waiter_create_order(p_token text,p_table_number text,p_items jsonb,p_customer_name text,p_notes text)
returns table(order_id uuid,order_number bigint,total_sar numeric) language plpgsql security definer set search_path=public as $$
begin if not public.staff_session_valid(p_token,'waiter') then raise exception 'Valid waiter session required'; end if;
 return query select * from public.waiter_create_order_unprotected(p_table_number,p_items,p_customer_name,p_notes); end; $$;
create or replace function public.staff_waiter_add_items(p_token text,p_order_id uuid,p_items jsonb)
returns boolean language plpgsql security definer set search_path=public as $$
begin if not public.staff_session_valid(p_token,'waiter') then raise exception 'Valid waiter session required'; end if;
 return public.waiter_add_items_unprotected(p_order_id,p_items); end; $$;
create or replace function public.staff_waiter_mark_served(p_token text,p_order_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin if not public.staff_session_valid(p_token,'waiter') then raise exception 'Valid waiter session required'; end if;
 return public.waiter_mark_order_served_unprotected(p_order_id); end; $$;
create or replace function public.staff_waiter_request_bill(p_token text,p_order_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin if not public.staff_session_valid(p_token,'waiter') then raise exception 'Valid waiter session required'; end if;
 return public.waiter_request_bill_unprotected(p_order_id); end; $$;

create or replace function public.staff_cashier_get_orders(p_token text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.staff_session_valid(p_token,'cashier') then raise exception 'Valid cashier session required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',o.id,'order_number',o.order_number,'order_type',o.order_type,'table_number',o.table_number,'customer_name',o.customer_name,
 'customer_phone',o.customer_phone,'notes',o.notes,'status',o.status,'payment_status',o.payment_status,
 'bill_requested_at',o.bill_requested_at,'total_sar',o.total_sar,'created_at',o.created_at,
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'order_id',i.order_id,'item_name_en',i.item_name_en,
 'item_name_ar',i.item_name_ar,'quantity',i.quantity,'line_total_sar',i.line_total_sar,
 'original_unit_price_sar',i.original_unit_price_sar,'discount_percent',i.discount_percent,'discount_sar',i.discount_sar,
 'extras',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'order_item_id',x.order_item_id,'extra_name_en',x.extra_name_en,
 'extra_name_ar',x.extra_name_ar,'quantity',x.quantity,'line_total_sar',x.line_total_sar))
 from public.restaurant_order_item_extras x where x.order_item_id=i.id),'[]'::jsonb)))
 from public.restaurant_order_items i where i.order_id=o.id),'[]'::jsonb)
 ) order by o.created_at desc),'[]'::jsonb) into result
 from public.restaurant_orders o where o.status<>'cancelled' and o.created_at>=now()-interval '7 days';
 return result;
end; $$;
create or replace function public.staff_cashier_confirm_payment(p_token text,p_order_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_status text; v_payment text;
begin
 if not public.staff_session_valid(p_token,'cashier') then raise exception 'Valid cashier session required'; end if;
 select status,payment_status into v_status,v_payment from public.restaurant_orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_status='cancelled' then raise exception 'Cannot take payment for a cancelled order'; end if;
 if v_payment='paid' then return true; end if;
 if v_payment<>'unpaid' then raise exception 'This order cannot be marked as paid'; end if;
 update public.restaurant_orders set payment_status='paid' where id=p_order_id; return true;
end; $$;

create or replace function public.staff_kitchen_get_orders(p_token text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.staff_session_valid(p_token,'kitchen') then raise exception 'Valid kitchen session required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'order_number',o.order_number,'order_type',o.order_type,
 'table_number',o.table_number,'customer_name',o.customer_name,'customer_phone',o.customer_phone,'notes',o.notes,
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
create or replace function public.staff_kitchen_update_status(p_token text,p_order_id uuid,p_new_status text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_current text;
begin
 if not public.staff_session_valid(p_token,'kitchen') then raise exception 'Valid kitchen session required'; end if;
 if p_new_status not in ('accepted','preparing','ready','completed') then raise exception 'Invalid order status'; end if;
 select status into v_current from public.restaurant_orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if not ((v_current='received' and p_new_status='accepted') or (v_current='accepted' and p_new_status='preparing')
 or (v_current='preparing' and p_new_status='ready') or (v_current='ready' and p_new_status='completed')) then
 raise exception 'This order cannot move from % to %',v_current,p_new_status; end if;
 update public.restaurant_orders set status=p_new_status where id=p_order_id; return true;
end; $$;

revoke all on function public.waiter_check_pin(text) from public,anon,authenticated;
revoke all on function public.waiter_get_active_orders(text) from public,anon,authenticated;
revoke all on function public.waiter_create_order(text,jsonb,text,text,text) from public,anon,authenticated;
revoke all on function public.waiter_add_items(uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.waiter_mark_order_served(uuid,text) from public,anon,authenticated;
revoke all on function public.waiter_request_bill(uuid,text) from public,anon,authenticated;
revoke all on function public.waiter_get_active_orders_unprotected() from public,anon,authenticated;
revoke all on function public.waiter_create_order_unprotected(text,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.waiter_add_items_unprotected(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.waiter_mark_order_served_unprotected(uuid) from public,anon,authenticated;
revoke all on function public.waiter_request_bill_unprotected(uuid) from public,anon,authenticated;
revoke all on function public.staff_session_valid(text,text) from public,anon,authenticated;
do $$ declare sig text; begin
 foreach sig in array array['staff_open_session(text,text)','staff_close_session(text)','staff_waiter_get_orders(text)',
 'staff_waiter_create_order(text,text,jsonb,text,text)','staff_waiter_add_items(text,uuid,jsonb)',
 'staff_waiter_mark_served(text,uuid)','staff_waiter_request_bill(text,uuid)','staff_cashier_get_orders(text)',
 'staff_cashier_confirm_payment(text,uuid)','staff_kitchen_get_orders(text)','staff_kitchen_update_status(text,uuid,text)']
 loop execute format('revoke all on function public.%s from public',sig);
 execute format('grant execute on function public.%s to anon,authenticated',sig); end loop;
end $$;
