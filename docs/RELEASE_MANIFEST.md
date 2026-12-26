# ASIL AL TAWOOK — Release Package Manifest

Prepared: 2026-12-27
Repository: https://github.com/sulaimankhanshawon-tech/ASIL-AL-TAWOOK
Branch: main
Release source commit at package preparation: 1079190328b128afdc3ddf28e7396e5ef338007c
Production: https://asil-al-tawook-xv3x.vercel.app/
Supabase project: obrlkmqqpsptpbexpktl

## Included in the source package

- Next.js application source under `app/`
- Public assets and service worker under `public/`
- Supabase schema, feature SQL, security hardening SQL and Edge Function source under `supabase/`
- `.env.example` with placeholders only
- `.gitignore`
- `package.json`
- `README.md`
- `docs/MASTER_PROMPT.md`
- `docs/RELEASE_CHECKLIST.md`
- `docs/DEPLOYMENT_AND_BACKUP.md`
- This manifest

## Explicitly not included

- `.env.local`, Vercel environment variables, Supabase secrets, service-role keys, database passwords, VAPID private keys or webhook secrets
- Live database backup or customer/order records
- Storage object binary backup (menu photos, branding assets)
- `node_modules/`, `.next/`, `.vercel/`, build/cache output
- A dependency lockfile: `package-lock.json` is not currently tracked. Generate it with the documented Node/npm process before treating a reproducible install as verified.

## Verification status

- Source inventory and release documentation: prepared.
- Supabase security review and targeted hardening: performed in the project history; see README and release checklist.
- Latest known Vercel deployment: successful for commit 1079190328b128afdc3ddf28e7396e5ef338007c.
- Local clean install, typecheck and production build: not run in this packaging environment.
- Full customer/staff end-to-end browser and device QA: not fully completed.
- Push notification delivery: unresolved; prior webhook calls returned HTTP 401. The webhook secret and Edge Function secret must be compared privately in Supabase; do not put either value in this package.
- Live database and storage backup: separate operator action required; see deployment/backup guide.

## Package integrity rules

1. Keep this repository independent from Tawook Basha and all other deployments.
2. Never add live credentials, customer exports or production database dumps to the public source repository.
3. Keep any database backup encrypted and access-restricted outside GitHub.
4. Recheck the source commit and archive contents after every release.
5. Do not describe this source archive as a complete disaster-recovery backup until database and storage backups have been separately created and verified.
