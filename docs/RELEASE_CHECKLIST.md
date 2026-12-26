# Release Checklist — ASIL AL TAWOOK

## Repository and build
- [x] Add release manifest and deployment/database/storage recovery guide.
- [x] Confirm source package excludes secrets and live customer data by policy.
- [ ] Confirm main branch commit and clean source tree.
- [ ] Generate and commit `package-lock.json` with Node.js 20+ / npm; currently no lockfile is tracked.
- [ ] Run npm run typecheck.
- [ ] Run npm run build.
- [ ] Confirm Vercel completed successfully for the exact release commit.
- [ ] Confirm no secret or private production data is tracked.

## Supabase and security
- [ ] Confirm project ref is obrlkmqqpsptpbexpktl.
- [ ] Confirm all application tables retain RLS.
- [ ] Verify public menu reads and no anonymous order/customer table reads.
- [ ] Verify admin authorization for admin mutations.
- [ ] Verify staff PIN hashing, separate role PINs, five-attempt lockout and eight-hour role-bound sessions.
- [ ] Verify staff role RPCs reject missing, expired, revoked and cross-role tokens.
- [ ] Verify order creation, tracking and notification RPC validation.
- [ ] Verify storage buckets are public-read only where intended and admin-write only.
- [ ] Resolve push webhook HTTP 401 and verify actual delivery to a test device without using production customer data.
- [ ] Verify Edge Function private secrets are configured outside source control.

## Functional QA
- [ ] Customer menu, categories, images, search and availability.
- [ ] Extras required/optional rules, quantities and price snapshots.
- [ ] Dine-in table QR and pickup QR.
- [ ] Checkout success, failure retry, duplicate submission protection and order tracking.
- [ ] WhatsApp opt-in discount gate and campaign consent recheck.
- [ ] Admin menu/category/product/photo CRUD.
- [ ] Kitchen status transitions.
- [ ] Cashier payment confirmation and cancelled/refunded order handling.
- [ ] Waiter create/add/serve/bill workflows.
- [ ] Reports, itemised totals, extras and multi-page PDF.
- [ ] Loyalty stamp accrual and reward redemption.
- [ ] English/Arabic layout and mobile Android testing.
- [ ] Browser push permission, subscription, delivery and unsubscribe.

## Backup contents
- [ ] Complete source tree and public assets.
- [ ] All SQL setup/migration files.
- [ ] .env.example only; no real secrets.
- [ ] README and deployment instructions.
- [ ] Master prompt and release manifest.
- [ ] Exclude node_modules, .next, .vercel, local env files, credentials, customer data and production DB dumps.
- [ ] Download and open the GitHub source ZIP; confirm source tree and docs are present.
- [ ] Separately create and verify encrypted database and storage backups.
