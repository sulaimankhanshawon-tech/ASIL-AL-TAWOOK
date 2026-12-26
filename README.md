# ASIL AL TAWOOK — Restaurant QR Ordering System

Independent, bilingual (English/Arabic) QR ordering and restaurant operations platform for ASIL AL TAWOOK, Jeddah. Currency: SAR. Built with Next.js 15, React 19 and Supabase.

## Production architecture

- GitHub: `sulaimankhanshawon-tech/ASIL-AL-TAWOOK` (main)
- Vercel: `https://asil-al-tawook-xv3x.vercel.app/`
- Supabase project ref: `obrlkmqqpsptpbexpktl`
- Supabase URL: `https://obrlkmqqpsptpbexpktl.supabase.co`
- Keep this deployment, database, storage and credentials independent from Tawook Basha and every other restaurant project.

## Features

### Customer experience
- Customer landing page opens directly to the bilingual menu.
- Dine-in table QR and pickup QR ordering.
- Product categories, product photos, availability, search and filtering.
- Customisable extras with required/optional selection rules and extra pricing.
- Cart, customer name/phone, order notes, WhatsApp marketing opt-in and order confirmation.
- Order tracking and customer order notifications.
- Published offers and percentage discounts gated by explicit WhatsApp opt-in; eligible discounts do not stack.

### Restaurant operations
- Admin control centre for menu, categories, products, photos, branding, offers, extras, customers, campaigns, QR codes, reports and loyalty.
- Kitchen display with order workflow.
- Cashier with payment confirmation.
- Waiter dashboard for table orders, adding items, serving and bill requests.
- Independent waiter, cashier and kitchen QR access with separate four-digit PINs.
- Staff PIN lockout after five failed attempts; role-bound sessions expire after eight hours.
- In-app notifications and browser push subscription support.

### Reporting and engagement
- Daily itemised sales report with PDF export.
- Loyalty card: 12 stamps; first completed order in a cycle earns 3 stamps, subsequent qualifying orders earn 1; reward redemption resets the cycle.
- Customer database with controlled manual contact entry.
- WhatsApp campaign centre restricted to customers with recorded opt-in. Campaign creation does not send messages automatically; staff review and send through WhatsApp.
- Branding settings include bilingual content, contact details, social links and Google Maps/review link.

## Brand system

Primary palette: forest green `#17452F`, cream `#F4F0E6`, warm wood `#A66F45`, champagne gold `#D4AF37`, sage `#B7C9B1`. Support English LTR and Arabic RTL layouts. Currency is SAR.

Restaurant contact details: `0533276688`.  
TikTok: https://www.tiktok.com/@asil.al.tawooq  
Instagram: https://www.instagram.com/asalaltawooq  
Maps: https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6

## Local development

Requirements: Node.js 20 or later and npm.

1. Clone this repository.
2. Copy `.env.example` to `.env.local`.
3. Set the Supabase project URL and publishable/anon client key for the ASIL AL TAWOOK project only.
4. Install dependencies with `npm install`.
5. Run `npm run dev`.
6. Run `npm run typecheck` and `npm run build` before release.

Environment variables:

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key used by the browser client |

Never put a service-role key, database password, VAPID private key or webhook secret in a `NEXT_PUBLIC_*` variable or source control. Configure private Edge Function secrets in Supabase's project secret settings.

## Supabase setup and SQL

Use only the ASIL AL TAWOOK Supabase project. SQL files in `supabase/` are the source-controlled database setup and feature migrations. The current production database has already had the listed feature SQL applied in stages; do not blindly replay all scripts against a live database.

Recommended fresh-project sequence:

1. Review and apply `supabase/schema.sql`.
2. Apply feature SQL files in dependency order: admin access; branding and storage; table settings; waiter and kitchen/cashier operations; separate staff PINs and role-bound sessions; extras; offers and discounts; customer marketing contacts and WhatsApp opt-in gate; customer order tracking; loyalty and redemption; notifications and push subscriptions.
3. Apply the security hardening scripts after the functions they protect: `security-revoke-legacy-whatsapp-consent.sql`, `revoke-anon-staff-push-subscription.sql` and `kitchen-minimise-customer-phone.sql`.
4. Review every script and its dependencies against the target project's migration history before applying. Some files use `CREATE OR REPLACE`, policies, or grants and are not a substitute for a verified migration plan.
5. Configure the `send-order-push` Edge Function and its private secrets separately. The database webhook and function shared secret must match. Do not commit or print secret values.
6. Create the initial administrator using the approved admin-access setup. Generate separate staff PINs in the QR Codes admin page.

For an existing production project, use Supabase migration history and the repository commit history as the authority; do not reset or reseed production data as part of setup.

## Security model

- Row Level Security is enabled on application tables.
- Public customer reads are limited to active menu/branding data; orders and customer records are not exposed through direct anonymous table reads.
- Order placement, tracking and staff workflows use database functions with server-side validation.
- Admin writes require administrator authorization.
- Staff access is role-bound (waiter/cashier/kitchen), using a hashed PIN and hashed session token. Never share a PIN outside its role.
- Marketing consent must be explicit. Campaign recipients are rechecked for consent before a WhatsApp chat is opened.
- Store only public client keys in browser environment variables. Protect private secrets in Supabase/Vercel settings.

## Release verification

Before production release, verify:

- Vercel build is successful for the intended commit.
- Customer ordering, dine-in table assignment, pickup, extras, discounts and order tracking.
- Admin menu/category/photo CRUD and bilingual branding.
- Separate staff QR/PIN flows, lockout, expiry and role isolation.
- Kitchen status transitions and cashier payment confirmation.
- Push notification webhook delivery and browser subscription.
- Reports/PDF, loyalty accrual/redemption and WhatsApp opt-in restrictions.
- Android/mobile layouts and Arabic RTL.
- No test orders or test customer data remain in production.

A successful deployment is not the same as complete end-to-end browser QA. Record which checks were performed and which remain unverified.

## Backup and reuse

Release package records are maintained in `docs/RELEASE_MANIFEST.md`; recovery and separate database/storage backup steps are in `docs/DEPLOYMENT_AND_BACKUP.md`. The GitHub branch ZIP is a source archive only, not a complete live-system backup.

For a release backup, include the complete source tree, SQL files, `.env.example`, deployment instructions, master prompt and a release manifest. Exclude `.env.local`, credentials, private keys, live customer data, database dumps containing personal data, and build/cache directories. Keep this project as the independent ASIL AL TAWOOK master; client deployments should be separately configured and must not reuse this restaurant's production data or credentials.
