-- Background Web Push subscriptions for ASIL AL TAWOOK.
create table if not exists public.restaurant_push_subscriptions (
 id uuid primary key default gen_random_uuid(),
 endpoint text not null unique,
 p256dh text not null,
 auth text not null,
 audience text not null check (audience in ('staff','customer')),
 user_id uuid references auth.users(id) on delete cascade,
 order_id uuid references public.restaurant_orders(id) on delete cascade,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint restaurant_push_subscription_owner_check check (
  (audience='staff' and user_id is not null and order_id is null)
  or (audience='customer' and user_id is null and order_id is not null)
 )
);
alter table public.restaurant_push_subscriptions enable row level security;
revoke all on public.restaurant_push_subscriptions from anon,authenticated;

create or replace function public.save_staff_push_subscription(p_endpoint text,p_p256dh text,p_auth text)
returns boolean language plpgsql security definer set search_path=public as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not public.is_restaurant_admin() then raise exception 'Administrator access required'; end if;
 if length(coalesce(p_endpoint,''))<20 or length(coalesce(p_p256dh,''))<20 or length(coalesce(p_auth,''))<8 then raise exception 'Invalid push subscription'; end if;
 insert into public.restaurant_push_subscriptions(endpoint,p256dh,auth,audience,user_id,order_id)
 values(p_endpoint,p_p256dh,p_auth,'staff',uid,null)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,audience='staff',user_id=uid,order_id=null,updated_at=now();
 return true;
end $$;
revoke all on function public.save_staff_push_subscription(text,text,text) from public;
revoke execute on function public.save_staff_push_subscription(text,text,text) from anon;
grant execute on function public.save_staff_push_subscription(text,text,text) to authenticated;

create or replace function public.save_customer_push_subscription(p_order_number bigint,p_customer_phone text,p_endpoint text,p_p256dh text,p_auth text)
returns boolean language plpgsql security definer set search_path=public as $$
declare oid uuid;
begin
 if p_order_number is null or length(regexp_replace(coalesce(p_customer_phone,''),'[^0-9]','','g'))<9
 or length(coalesce(p_endpoint,''))<20 or length(coalesce(p_p256dh,''))<20 or length(coalesce(p_auth,''))<8 then
  raise exception 'Valid order, mobile and push subscription are required';
 end if;
 select id into oid from public.restaurant_orders
 where order_number=p_order_number
 and regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g')=regexp_replace(coalesce(p_customer_phone,''),'[^0-9]','','g');
 if oid is null then raise exception 'Order details could not be verified'; end if;
 insert into public.restaurant_push_subscriptions(endpoint,p256dh,auth,audience,user_id,order_id)
 values(p_endpoint,p_p256dh,p_auth,'customer',null,oid)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,audience='customer',user_id=null,order_id=oid,updated_at=now();
 return true;
end $$;
revoke all on function public.save_customer_push_subscription(bigint,text,text,text,text) from public;
grant execute on function public.save_customer_push_subscription(bigint,text,text,text,text) to anon,authenticated;

create or replace function public.remove_staff_push_subscription(p_endpoint text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 delete from public.restaurant_push_subscriptions where endpoint=p_endpoint and user_id=auth.uid() and audience='staff';
 return true;
end $$;
revoke all on function public.remove_staff_push_subscription(text) from public;
revoke execute on function public.remove_staff_push_subscription(text) from anon;
grant execute on function public.remove_staff_push_subscription(text) to authenticated;
