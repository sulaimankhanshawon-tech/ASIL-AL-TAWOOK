# Deployment and Backup Guide

## Production targets

- Website: https://asil-al-tawook-xv3x.vercel.app/
- GitHub: https://github.com/sulaimankhanshawon-tech/ASIL-AL-TAWOOK
- Supabase project ref: `obrlkmqqpsptpbexpktl`
- Supabase URL: `https://obrlkmqqpsptpbexpktl.supabase.co`

Do not point this project at another restaurant's Supabase project or reuse its credentials.

## Restore the source

1. Download the repository ZIP from GitHub or clone the `main` branch.
2. Install Node.js 20 or later.
3. Copy `.env.example` to `.env.local`.
4. Fill in only the public Supabase URL and publishable/anon key for this project.
5. Run `npm install`. This repository currently has no committed `package-lock.json`; npm will resolve dependency versions and create one. Commit the generated lockfile after reviewing it.
6. Run `npm run typecheck`, then `npm run build`.
7. Configure the same public environment variables in the Vercel project before deploying.
8. Configure private Edge Function secrets in Supabase separately. Never place private secrets in source control or browser variables.

## Database backup

Use the Supabase Dashboard for project `obrlkmqqpsptpbexpktl`.

1. Open Database → Backups and confirm the available backup schedule and most recent successful backup.
2. For an independent export, use Supabase's supported database backup/export workflow for the project. Store the resulting dump in encrypted, access-restricted storage outside this public repository.
3. Record the backup timestamp, project ref, format and restore-test result in a private operations record.
4. Do not export customer/order personal data into this public GitHub repository.
5. Before restoring, confirm the target project ref and take a fresh backup of the target.

SQL files in `supabase/` are source-controlled setup and migration material. They are not a substitute for a point-in-time backup of the live production database. Do not blindly replay all SQL files on the live database.

## Storage backup

The production project uses the `menu-photos` and `restaurant-branding` buckets.

1. Export/download all objects from both buckets using the Supabase Dashboard or an authenticated storage export process.
2. Preserve object paths and file names so database references remain valid.
3. Store the archive privately and encrypted; do not upload customer data or private files to this repository.
4. Record object counts and verify that the archive can be opened and sample images can be restored.

## Private push notification configuration

The `send-order-push` Edge Function requires a private `PUSH_WEBHOOK_SECRET`. The database webhook must send the same value in its expected header. Previous function logs showed HTTP 401 responses, so delivery remains unverified. Compare the two values privately in Supabase Dashboard; never paste them into chat, GitHub, logs or this document. Do not disable the secret check.

## Release validation

- Confirm Vercel deployment success for the exact commit.
- Run a clean dependency install, typecheck and production build.
- Test customer ordering and staff workflows on supported mobile devices.
- Verify PDF output, Arabic RTL, loyalty, discounts and WhatsApp consent restrictions.
- Test push delivery with a dedicated test device and without creating test customer/order data in production.
- Keep results in `docs/RELEASE_CHECKLIST.md`.

## Recovery boundaries

The GitHub source ZIP restores application source only. A complete recovery requires:
- Source archive
- Database backup
- Storage object backup
- Private deployment configuration restored manually from a secure password manager/secret store

Never commit secrets or unencrypted production database dumps.
