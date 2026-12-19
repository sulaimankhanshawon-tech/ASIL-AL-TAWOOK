-- ASIL AL TAWOOK bilingual order notifications. Run in Supabase SQL Editor.
create table if not exists public.restaurant_notifications (
 id uuid primary key default gen_random_uuid(),
 audience text not null check (audience in ('staff','customer')),
 order_id uuid not null references public.restaurant_orders(id) on delete cascade,
 order_number bigint not null, event_key text not null,
 title_en text not null, title_ar text not null,
 body_en text not null, body_ar text not null,
 created_at timestamptz not null default now(), read_at timestamptz,
 unique(order_id,audience,event_key)
);
create index if not exists restaurant_notifications_staff_unread_idx
 on public.restaurant_notifications(created_at desc) where audience='staff' and read_at is null;
alter table public.restaurant_notifications enable row level security;
revoke all on public.restaurant_notifications from anon,authenticated;
drop policy if exists "Admins can read restaurant notifications" on public.restaurant_notifications;
create policy "Admins can read restaurant notifications" on public.restaurant_notifications
 for select to authenticated using(audience='staff' and public.is_restaurant_admin());
drop policy if exists "Admins can mark restaurant notifications read" on public.restaurant_notifications;
create policy "Admins can mark restaurant notifications read" on public.restaurant_notifications
 for update to authenticated using(audience='staff' and public.is_restaurant_admin())
 with check(audience='staff' and public.is_restaurant_admin());
grant select,update on public.restaurant_notifications to authenticated;

create or replace function public.create_restaurant_order_notifications()
returns trigger language plpgsql security definer set search_path=public as $$
declare ev text; te text; ta text; be text; ba text;
begin
 if tg_op='INSERT' then
  insert into public.restaurant_notifications(audience,order_id,order_number,event_key,title_en,title_ar,body_en,body_ar) values
  ('staff',new.id,new.order_number,'new_order','New order received','تم استلام طلب جديد','Order #'||new.order_number||' is waiting in the kitchen.','الطلب رقم '||new.order_number||' بانتظار فريق المطبخ.'),
  ('customer',new.id,new.order_number,'order_received','Order received','تم استلام الطلب','We have received your order #'||new.order_number||'.','استلمنا طلبك رقم '||new.order_number||'.');
  return new;
 end if;
 if new.status is distinct from old.status then
  ev:='status_'||new.status;
  case new.status
   when 'accepted' then te:='Order accepted'; ta:='تم قبول الطلب'; be:='Our team has accepted order #'||new.order_number||'.'; ba:='قام فريقنا بقبول الطلب رقم '||new.order_number||'.';
   when 'preparing' then te:='Order is being prepared'; ta:='طلبك قيد التحضير'; be:='Fresh preparation has started for order #'||new.order_number||'.'; ba:='بدأ تحضير طلبك رقم '||new.order_number||'.';
   when 'ready' then te:='Your order is ready'; ta:='طلبك جاهز'; be:='Order #'||new.order_number||' is ready for collection.'; ba:='الطلب رقم '||new.order_number||' جاهز للاستلام.';
   when 'completed' then te:='Order completed'; ta:='اكتمل الطلب'; be:='Thank you for choosing ASIL AL TAWOOK.'; ba:='شكراً لاختياركم أصيل الطاووق.';
   when 'cancelled' then te:='Order cancelled'; ta:='تم إلغاء الطلب'; be:='Order #'||new.order_number||' has been cancelled.'; ba:='تم إلغاء الطلب رقم '||new.order_number||'.';
   else return new;
  end case;
  insert into public.restaurant_notifications(audience,order_id,order_number,event_key,title_en,title_ar,body_en,body_ar)
  values('customer',new.id,new.order_number,ev,te,ta,be,ba) on conflict do nothing;
 end if;
 if new.payment_status is distinct from old.payment_status and new.payment_status='paid' then
  insert into public.restaurant_notifications(audience,order_id,order_number,event_key,title_en,title_ar,body_en,body_ar)
  values('customer',new.id,new.order_number,'payment_confirmed','Payment confirmed','تم تأكيد الدفع',
  'Payment for order #'||new.order_number||' has been confirmed.','تم تأكيد الدفع للطلب رقم '||new.order_number||'.') on conflict do nothing;
 end if;
 return new;
end $$;
drop trigger if exists restaurant_order_notifications_trigger on public.restaurant_orders;
create trigger restaurant_order_notifications_trigger after insert or update of status,payment_status
 on public.restaurant_orders for each row execute function public.create_restaurant_order_notifications();

create or replace function public.get_customer_order_notifications(p_order_number bigint,p_customer_phone text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare oid uuid; result jsonb;
begin
 if p_order_number is null or length(regexp_replace(coalesce(p_customer_phone,''),'[^0-9]','','g'))<9 then return '[]'::jsonb; end if;
 select id into oid from public.restaurant_orders where order_number=p_order_number
 and regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g')=regexp_replace(coalesce(p_customer_phone,''),'[^0-9]','','g');
 if oid is null then return '[]'::jsonb; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'event_key',event_key,'title_en',title_en,'title_ar',title_ar,
 'body_en',body_en,'body_ar',body_ar,'created_at',created_at) order by created_at desc),'[]'::jsonb)
 into result from public.restaurant_notifications where order_id=oid and audience='customer';
 return result;
end $$;
revoke all on function public.get_customer_order_notifications(bigint,text) from public;
grant execute on function public.get_customer_order_notifications(bigint,text) to anon,authenticated;
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='restaurant_notifications') then
  alter publication supabase_realtime add table public.restaurant_notifications;
 end if;
end $$;
