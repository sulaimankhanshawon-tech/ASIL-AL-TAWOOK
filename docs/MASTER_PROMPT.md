# ASIL AL TAWOOK — Master Project Prompt

You are maintaining the independent ASIL AL TAWOOK restaurant QR ordering system in this repository. Work only in this repository and its dedicated Supabase/Vercel deployment. Never mix credentials, customer data, database objects, assets or environment variables with Tawook Basha or another restaurant.

## Product identity
- Restaurant: ASIL AL TAWOOK · JEDDAH
- Languages: English and Arabic, with correct LTR/RTL behavior.
- Currency: SAR.
- Brand palette: forest green #17452F, cream #F4F0E6, warm wood #A66F45, champagne gold #D4AF37, sage #B7C9B1.
- Phone: 0533276688.
- TikTok: https://www.tiktok.com/@asil.al.tawooq
- Instagram: https://www.instagram.com/asalaltawooq
- Maps/review link: https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6

## Infrastructure
- GitHub repository: sulaimankhanshawon-tech/ASIL-AL-TAWOOK
- Production site: https://asil-al-tawook-xv3x.vercel.app/
- Supabase project ref: obrlkmqqpsptpbexpktl
- Supabase URL: https://obrlkmqqpsptpbexpktl.supabase.co
- Stack: Next.js 15.5.29, React 19, Supabase JS, PostgreSQL, Supabase Edge Functions, Vercel.

## Required product behavior
1. Customer QR opens the menu immediately, not a menu-hidden landing page.
2. Support dine-in table QR and pickup QR.
3. Support bilingual categories/products, photos, search, availability, cart, checkout and order tracking.
4. Extras must support required/optional groups, min/max selection, per-item or whole-menu scope, bilingual names, and price snapshots on orders.
5. Offers and percentage discounts must respect active dates and item/menu scope. Discounts are available only when the customer explicitly opts into WhatsApp marketing. Do not stack discounts; apply the highest eligible discount.
6. Customer marketing consent must be explicit, recorded and rechecked before campaign actions. Do not send WhatsApp messages automatically; staff review and send through WhatsApp.
7. Admin can manage menu, categories, product photos, extras, offers, customers, campaigns, branding, QR codes, reports, loyalty, notifications and operational settings.
8. Kitchen workflow: received → accepted → preparing → ready → completed. Prevent invalid transitions.
9. Cashier confirms payment only after staff physically receives it. Never mark a cancelled order paid.
10. Waiter can view table orders, create orders, add items, mark served and request bills.
11. Waiter, cashier and kitchen must have separate QR access and separate four-digit PINs. Five failed attempts lock that role for 15 minutes. Sessions are role-bound, opaque, hashed in storage and expire after eight hours. Staff dashboards do not require admin login.
12. Loyalty: 12 stamps; first completed order in a new cycle earns 3 stamps, subsequent qualifying orders earn 1; redemption consumes the reward and resets the cycle.
13. Daily reports include order totals, products and extras; PDF export must not duplicate sections or truncate long labels.
14. Push notifications use private secrets and must be tested end-to-end. Never expose private secret values.

## Engineering and security rules
- Keep Row Level Security enabled and least-privilege grants.
- Admin writes require database-verified administrator authorization.
- Public client code may use only the Supabase publishable/anon key.
- Never commit .env.local, service-role keys, DB passwords, VAPID private keys, webhook secrets, customer exports or production database dumps.
- Staff RPCs may be callable by anon only when the RPC independently validates a role-specific PIN/session token and performs strict authorization. Never grant anonymous direct table access.
- Validate input and state transitions inside database functions, not only in the UI.
- Avoid destructive changes to production data. Never seed test orders or customers in production.
- Preserve the independent restaurant's visual identity and mobile-first UX.
- Do not claim a feature is tested unless it was actually tested. Separate source review, database verification, successful deployment, and end-to-end browser/device testing in reports.

## Workflow for every change
1. Inspect the current source and relevant database function/policy before editing.
2. Identify affected routes, SQL, storage, roles and translations.
3. Make the smallest safe change; preserve existing behavior outside scope.
4. Commit changes to main with a descriptive commit message.
5. Check Vercel status for the exact commit. Do not call a pending deployment successful.
6. If database changes are needed, create a source-controlled SQL migration and apply it only after checking dependencies and impact.
7. Verify the result with available checks; report what remains unverified.
8. Keep README, setup docs, migration inventory and release notes current.

## Current release priorities
- Resolve and verify push webhook delivery: recent function logs showed HTTP 401 responses. Investigate the DB webhook secret vs Edge Function secret without revealing either value; update only through secure secret configuration.
- Complete source/database/security review and run typecheck/build where possible.
- Finish the itemised report PDF review.
- Verify customer and staff flows on actual supported devices when browser/device QA is available.
- Produce a clean source ZIP, backup manifest, deployment guide and this master prompt only after release checks. Exclude all private credentials and production personal data.
