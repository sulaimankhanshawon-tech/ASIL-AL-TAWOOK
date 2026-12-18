-- ASIL AL TAWOOK loyalty reward redemption
-- Run once after loyalty-programme.sql.

create table if not exists public.loyalty_redemptions (
  id uuid primary key default gen_random_uuid(),
  phone_digits text not null references public.loyalty_members(phone_digits),
  reward_title_en text not null,
  reward_title_ar text not null,
  redeemed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.loyalty_redemptions enable row level security;
revoke all on public.loyalty_redemptions from anon, authenticated;

create or replace function public.cashier_redeem_loyalty_reward(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_member public.loyalty_members%rowtype;
  v_settings public.loyalty_settings%rowtype;
begin
  if not public.is_restaurant_admin() then
    raise exception 'Not authorised';
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if length(v_phone) < 9 or length(v_phone) > 15 then
    raise exception 'Enter the customer phone number used for the loyalty card';
  end if;

  select * into v_member
  from public.loyalty_members
  where phone_digits = v_phone
  for update;

  if not found or v_member.rewards_available < 1 then
    raise exception 'No reward is available for this phone number';
  end if;

  select * into v_settings from public.loyalty_settings where id = true;

  insert into public.loyalty_redemptions
    (phone_digits, reward_title_en, reward_title_ar, redeemed_by)
  values
    (v_phone, v_settings.reward_title_en, v_settings.reward_title_ar, auth.uid());

  update public.loyalty_members
  set rewards_available = rewards_available - 1,
      stamps = 0,
      completed_orders = 0,
      updated_at = now()
  where phone_digits = v_phone;

  return jsonb_build_object(
    'success', true,
    'reward_title_en', v_settings.reward_title_en,
    'reward_title_ar', v_settings.reward_title_ar,
    'rewards_remaining', v_member.rewards_available - 1,
    'stamps', 0
  );
end;
$$;

revoke all on function public.cashier_redeem_loyalty_reward(text) from public, anon;
grant execute on function public.cashier_redeem_loyalty_reward(text) to authenticated;
