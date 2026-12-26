-- Manual customer contact entry for restaurant administrators.
-- Applied to Supabase project obrlkmqqpsptpbexpktl.

create or replace function public.admin_add_customer_marketing_contact(
  p_phone text,
  p_customer_name text default null,
  p_whatsapp_consent boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_display text;
begin
  if auth.uid() is null or not public.is_restaurant_admin() then
    raise exception 'Only restaurant administrators can add customer contacts';
  end if;

  v_display := btrim(coalesce(p_phone, ''));
  v_phone := regexp_replace(v_display, '[^0-9]', '', 'g');
  if v_phone like '00%' then v_phone := substr(v_phone, 3); end if;
  if length(v_phone) = 10 and v_phone like '05%' then
    v_phone := '966' || substr(v_phone, 2);
  elsif length(v_phone) = 9 and v_phone like '5%' then
    v_phone := '966' || v_phone;
  end if;

  if length(v_phone) not between 9 and 15 then
    raise exception 'Enter a valid phone number including country code';
  end if;

  insert into public.customer_marketing_contacts (
    phone_digits, phone_display, customer_name, total_orders,
    whatsapp_marketing_opt_in, whatsapp_consent_at, created_at, updated_at
  ) values (
    v_phone, v_display, nullif(btrim(coalesce(p_customer_name, '')), ''),
    0, coalesce(p_whatsapp_consent, false),
    case when coalesce(p_whatsapp_consent, false) then now() else null end,
    now(), now()
  )
  on conflict (phone_digits) do update set
    phone_display = excluded.phone_display,
    customer_name = coalesce(excluded.customer_name, customer_marketing_contacts.customer_name),
    whatsapp_marketing_opt_in =
      customer_marketing_contacts.whatsapp_marketing_opt_in or excluded.whatsapp_marketing_opt_in,
    whatsapp_consent_at = case
      when excluded.whatsapp_marketing_opt_in then now()
      else customer_marketing_contacts.whatsapp_consent_at
    end,
    whatsapp_opt_out_at = case
      when excluded.whatsapp_marketing_opt_in then null
      else customer_marketing_contacts.whatsapp_opt_out_at
    end,
    updated_at = now();

  return true;
end;
$$;

revoke all on function public.admin_add_customer_marketing_contact(text, text, boolean) from public, anon;
grant execute on function public.admin_add_customer_marketing_contact(text, text, boolean) to authenticated;
