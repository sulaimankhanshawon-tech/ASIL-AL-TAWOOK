-- WhatsApp Campaign Centre
-- Campaigns are records and recipient snapshots only. This migration does not send messages.
create table if not exists public.whatsapp_marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  message_en text not null,
  message_ar text not null,
  offer_id uuid null references public.restaurant_marketing_offers(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','ready','completed','cancelled')),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.whatsapp_marketing_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.whatsapp_marketing_campaigns(id) on delete cascade,
  phone_digits text not null,
  phone_display text not null,
  customer_name text null,
  status text not null default 'queued' check (status in ('queued','opened','sent','failed','excluded')),
  opened_at timestamptz null,
  sent_at timestamptz null,
  created_at timestamptz not null default now(),
  unique(campaign_id, phone_digits)
);
create index if not exists whatsapp_campaigns_created_at_idx on public.whatsapp_marketing_campaigns(created_at desc);
create index if not exists whatsapp_campaign_recipients_campaign_idx on public.whatsapp_marketing_campaign_recipients(campaign_id);
alter table public.whatsapp_marketing_campaigns enable row level security;
alter table public.whatsapp_marketing_campaign_recipients enable row level security;
revoke all on public.whatsapp_marketing_campaigns from anon, authenticated;
revoke all on public.whatsapp_marketing_campaign_recipients from anon, authenticated;
grant select, insert, update, delete on public.whatsapp_marketing_campaigns to authenticated;
grant select, insert, update, delete on public.whatsapp_marketing_campaign_recipients to authenticated;
drop policy if exists "Admins manage WhatsApp campaigns" on public.whatsapp_marketing_campaigns;
create policy "Admins manage WhatsApp campaigns" on public.whatsapp_marketing_campaigns
for all to authenticated using (public.is_restaurant_admin()) with check (public.is_restaurant_admin());
drop policy if exists "Admins manage WhatsApp campaign recipients" on public.whatsapp_marketing_campaign_recipients;
create policy "Admins manage WhatsApp campaign recipients" on public.whatsapp_marketing_campaign_recipients
for all to authenticated using (public.is_restaurant_admin()) with check (public.is_restaurant_admin());
