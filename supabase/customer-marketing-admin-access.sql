-- Allow restaurant administrators to view customer marketing contacts.
-- Customer records remain unavailable to anonymous users and non-admin accounts.

grant select on public.customer_marketing_contacts to authenticated;

drop policy if exists "Admins can view customer marketing contacts" on public.customer_marketing_contacts;
create policy "Admins can view customer marketing contacts"
on public.customer_marketing_contacts
for select
to authenticated
using (public.is_restaurant_admin());
