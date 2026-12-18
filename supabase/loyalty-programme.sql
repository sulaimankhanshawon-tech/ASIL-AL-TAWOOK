-- ASIL AL TAWOOK loyalty programme
-- Run once in the ASIL AL TAWOOK Supabase SQL Editor.

create table if not exists public.loyalty_settings (
  id boolean primary key default true check (id = true),
  reward_title_en text not null default 'Free restaurant reward',
  reward_title_ar text not null default 'مكافأة مجانية من المطعم',
  updated_at timestamptz not null default now()
);

insert into public.loyalty_settings (id) values (true)
on conflict (id) do nothing;

create table if not exists public.loyalty_members (
  phone_digits text primary key,
  stamps integer not null default 0 check (stamps between 0 and 12),
  completed_orders integer not null default 0 check (completed_orders >= 0),
  rewards_available integer not null default 0 check (rewards_available >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.restaurant_orders(id) on delete cascade,
  phone_digits text not null references public.loyalty_members(phone_digits) on delete cascade,
  stamps_awarded integer not null default 0 check (stamps_awarded between 0 and 3),
  created_at timestamptz not null default now()
);

alter table public.loyalty_settings enable row level security;
alter table public.loyalty_members enable row level security;
alter table public.loyalty_ledger enable row level security;

revoke all on public.loyalty_settings, public.loyalty_members, public.loyalty_ledger from anon, authenticated;

create or replace function public.award_loyalty_stamps_on_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_member public.loyalty_members%rowtype;
  v_award integer := 0;
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    v_phone := regexp_replace(coalesce(new.customer_phone, ''), '[^0-9]', '', 'g');
    if length(v_phone) >= 9 then
      insert into public.loyalty_members(phone_digits) values (v_phone)
      on conflict (phone_digits) do nothing;

      select * into v_member
      from public.loyalty_members
      where phone_digits = v_phone
      for update;

      if not exists (select 1 from public.loyalty_ledger where order_id = new.id) then
        if v_member.completed_orders = 0 then
          v_award := 3;
        elsif v_member.stamps < 12 then
          v_award := 1;
        end if;

        insert into public.loyalty_ledger(order_id, phone_digits, stamps_awarded)
        values (new.id, v_phone, v_award)
        on conflict (order_id) do nothing;

        update public.loyalty_members
        set completed_orders = completed_orders + 1,
            stamps = least(12, stamps + v_award),
            rewards_available = rewards_available +
              case when stamps < 12 and stamps + v_award >= 12 then 1 else 0 end,
            updated_at = now()
        where phone_digits = v_phone;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists restaurant_order_loyalty_completion on public.restaurant_orders;
create trigger restaurant_order_loyalty_completion
after update of status on public.restaurant_orders
for each row execute function public.award_loyalty_stamps_on_completion();

create or replace function public.get_loyalty_card(p_phone text)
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
  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if length(v_phone) < 9 or length(v_phone) > 15 then return null; end if;

  select * into v_member from public.loyalty_members where phone_digits = v_phone;
  if not found then
    select * into v_settings from public.loyalty_settings where id = true;
    return jsonb_build_object(
      'stamps', 0, 'completed_orders', 0, 'rewards_available', 0,
      'reward_title_en', v_settings.reward_title_en,
      'reward_title_ar', v_settings.reward_title_ar
    );
  end if;

  select * into v_settings from public.loyalty_settings where id = true;
  return jsonb_build_object(
    'stamps', v_member.stamps,
    'completed_orders', v_member.completed_orders,
    'rewards_available', v_member.rewards_available,
    'reward_title_en', v_settings.reward_title_en,
    'reward_title_ar', v_settings.reward_title_ar
  );
end;
$$;

create or replace function public.admin_update_loyalty_reward(p_title_en text, p_title_ar text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_restaurant_admin() then raise exception 'Not authorised'; end if;
  if length(trim(coalesce(p_title_en,''))) < 2 or length(trim(coalesce(p_title_ar,''))) < 2 then
    raise exception 'Enter the reward in English and Arabic';
  end if;
  update public.loyalty_settings
  set reward_title_en = trim(p_title_en),
      reward_title_ar = trim(p_title_ar),
      updated_at = now()
  where id = true;
  return true;
end;
$$;

revoke all on function public.get_loyalty_card(text) from public;
grant execute on function public.get_loyalty_card(text) to anon, authenticated;
revoke all on function public.admin_update_loyalty_reward(text,text) from public, anon;
grant execute on function public.admin_update_loyalty_reward(text,text) to authenticated;
