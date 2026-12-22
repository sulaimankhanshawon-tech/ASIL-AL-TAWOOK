-- ASIL AL TAWOOK customer database and marketing foundation
-- Run in the Supabase SQL Editor for the ASIL AL TAWOOK project.

create table if not exists public.customer_marketing_contacts (
  phone_digits text primary key,
  phone_display text not null,
  customer_name text,
  total_orders integer not null default 0 check (total_orders >= 0),
  last_order_at timestamptz,
  whatsapp_marketing_opt_in boolean not null default false,
  whatsapp_consent_at timestamptz,
  whatsapp_opt_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_marketing_phone_digits_check check (length(phone_digits) between 9 and 15)
);

create index if not exists customer_marketing_last_order_idx
  on public.customer_marketing_contacts(last_order_at desc);

alter table public.customer_marketing_contacts enable row level security;
revoke all on public.customer_marketing_contacts from anon, authenticated;

-- Capture every customer who places an order. This does not grant marketing permission.
create or replace function public.sync_customer_marketing_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
begin
  v_phone := regexp_replace(coalesce(new.customer_phone, ''), '[^0-9]', '', 'g');
  if length(v_phone) between 9 and 15 then
    insert into public.customer_marketing_contacts (
      phone_digits, phone_display, customer_name, total_orders, last_order_at
    ) values (
      v_phone, new.customer_phone, new.customer_name, 1, new.created_at
    )
    on conflict (phone_digits) do update set
      phone_display = excluded.phone_display,
      customer_name = coalesce(nullif(excluded.customer_name, ''), customer_marketing_contacts.customer_name),
      total_orders = customer_marketing_contacts.total_orders + 1,
      last_order_at = greatest(customer_marketing_contacts.last_order_at, excluded.last_order_at),
      updated_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists restaurant_order_customer_capture on public.restaurant_orders;
create trigger restaurant_order_customer_capture
after insert on public.restaurant_orders
for each row execute function public.sync_customer_marketing_contact();

-- Customers can record or withdraw their own marketing preference from checkout.
-- The phone number is normalized; this RPC does not expose the customer database.
create or replace function public.set_customer_whatsapp_marketing_preference(
  p_customer_phone text,
  p_opt_in boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
begin
  v_phone := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g');
  if length(v_phone) not between 9 and 15 then
    raise exception 'A valid mobile number is required';
  end if;

  insert into public.customer_marketing_contacts (
    phone_digits, phone_display, whatsapp_marketing_opt_in,
    whatsapp_consent_at, whatsapp_opt_out_at
  ) values (
    v_phone, p_customer_phone, p_opt_in,
    case when p_opt_in then now() else null end,
    case when not p_opt_in then now() else null end
  )
  on conflict (phone_digits) do update set
    phone_display = excluded.phone_display,
    whatsapp_marketing_opt_in = excluded.whatsapp_marketing_opt_in,
    whatsapp_consent_at = case
      when excluded.whatsapp_marketing_opt_in then now()
      else customer_marketing_contacts.whatsapp_consent_at end,
    whatsapp_opt_out_at = case
      when not excluded.whatsapp_marketing_opt_in then now()
      else null end,
    updated_at = now();

  return true;
end;
$$;

revoke all on function public.set_customer_whatsapp_marketing_preference(text, boolean) from public;
grant execute on function public.set_customer_whatsapp_marketing_preference(text, boolean) to anon, authenticated;

create table if not exists public.restaurant_marketing_offers (
  id uuid primary key default gen_random_uuid(),
  title_en text not null,
  title_ar text not null,
  description_en text not null default '',
  description_ar text not null default '',
  discount_label text not null default '',
  image_url text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.restaurant_marketing_offers enable row level security;

drop policy if exists "Public can view current published offers" on public.restaurant_marketing_offers;
create policy "Public can view current published offers"
on public.restaurant_marketing_offers for select to anon, authenticated
using (
  is_published = true
  and starts_at <= now()
  and (ends_at is null or ends_at > now())
);

drop policy if exists "Admins manage restaurant offers" on public.restaurant_marketing_offers;
create policy "Admins manage restaurant offers"
on public.restaurant_marketing_offers for all to authenticated
using (public.is_restaurant_admin())
with check (public.is_restaurant_admin());

grant select on public.restaurant_marketing_offers to anon, authenticated;
grant insert, update, delete on public.restaurant_marketing_offers to authenticated;
