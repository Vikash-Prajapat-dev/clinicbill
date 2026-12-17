# ClinicBill

Free, open-source OPD and IPD billing for small Indian hospitals and clinics. Runs on one PC, with no internet.

**Live demo:** https://clinicbill.vercel.app (sample data, reset every night; do not enter real patient details).

**Status:** Phase 7 of 7 (sign-in, roles, users, hospital settings, rate list, patients, OPD bills, payments and receipts, IPD admissions, advances, interim and final bills, refunds, collection reports, day-end cash closing, dues, CSV and Tally export, audit log, backups, retention, landing page, demo mode, Hindi screens, install as an app, end-to-end tests, CI, admin guide). See [SPEC.md](SPEC.md), [DECISIONS.md](DECISIONS.md) and, for whoever runs it at a hospital, [ADMIN_GUIDE.md](ADMIN_GUIDE.md).

> **Pilot release.** ClinicBill is new and has been tested with sample data only. It has not yet been used in a real hospital, printed on every kind of printer, or reviewed by an accountant or a security expert. If you use it for real billing, run it alongside your paper records for a few weeks, check the totals against your own, and keep backups off the PC. It comes with no warranty (see [LICENSE](LICENSE)). Exporting or deleting one patient's data on request is not built yet. Found a security problem? See [SECURITY.md](SECURITY.md).

## Install

Needs Docker Desktop (and internet the first time, to build). Three commands:

```bash
git clone https://github.com/Vikash-Prajapat-dev/clinicbill.git && cd clinicbill
cp .env.example .env          # then open .env and change every "change-me"
docker compose up -d
```

Open http://localhost:3003. Health check: http://localhost:3003/api/health. Step-by-step help, with backups and troubleshooting, is in [ADMIN_GUIDE.md](ADMIN_GUIDE.md).

To look around with invented patients and bills, run this once on a practice install:

```bash
docker compose exec app npx prisma db seed    # 40 services, 30 patients, 60 bills, 4 logins
```

For a real hospital, do not seed (sample bills cannot be deleted). Create the first admin instead:

```bash
docker compose exec -e ADMIN_NAME="Your Name" -e ADMIN_PHONE=9XXXXXXXXX -e ADMIN_PASSWORD="a-long-password" app npm run create-admin
```

Demo logins, password `ClinicBill@123`:

| Role | Phone |
| --- | --- |
| Admin | 9000000001 |
| Clerk | 9000000002, 9000000003 |
| Accounts | 9000000004 |

## Backups

The `backup` service writes an encrypted copy of the database to `./backups` once a day (or as soon as the PC is next on) and keeps 14 days. Set `BACKUP_PASSPHRASE` in `.env` to 12 characters or more, or nothing is backed up. Keep the passphrase somewhere other than this PC, and copy the files to a pen drive or another PC: a backup on the same disk does not survive a dead disk.

```bash
docker compose ps backup                      # "healthy" means there is a backup from the last 26 hours
docker compose run --rm backup now            # back up right now
```

To restore (this replaces the current data with the backup's):

```bash
docker compose stop app
docker compose run --rm backup restore /backups/clinicbill-YYYY-MM-DD_HHMMSS.dump.gpg
docker compose start app
```

## Old patient details

After `RETENTION_DAYS` (default 90, smallest 30) with no bill, payment or stay, and nothing owed either way, a patient's name, mobile number and address are removed. Bill numbers and amounts stay. **This cannot be undone** except by restoring a backup. A returning patient is registered again.

## Install as an app

ClinicBill can sit on the desktop or home screen like an app. It still needs the server: nothing is billed offline on a second device.

On the billing PC itself, open http://localhost:3003, sign in and press **Install app** (or use the install icon in the address bar).

Browsers only allow this over HTTPS on other computers and phones. To turn HTTPS on:

```bash
# in .env set SERVER_HOST to this PC's network address, such as 192.168.1.10
docker compose --profile https up -d
docker compose cp https:/data/caddy/pki/authorities/local/root.crt ./clinicbill-root.crt
```

Copy `clinicbill-root.crt` to each other device and add it as a trusted certificate authority (on Windows: double-click, **Install Certificate**, **Local Machine**, **Trusted Root Certification Authorities**). Then open `https://<that address>` there. The certificate is made by your own PC; install it only on the clinic's devices. Use a fixed address for the billing PC, or the certificate stops matching when the address changes. Port 443 must be free.

## Public demo on Vercel

The landing page is at `/`. The demo is the same app with invented data, a warning banner, one-click logins and a nightly reset. **Never put real patient data on it.**

1. Push the code to GitHub and import the repo at vercel.com (framework: Next.js, default settings).
2. Create a free Postgres database at Neon.
3. In Vercel, under **Environment Variables**, set:
   - `DEMO_MODE` = `true`
   - `DATABASE_URL` = the Neon connection string
   - `AUTH_SECRET` = 32 or more random characters
   - `CRON_SECRET` = another 16 or more random characters
4. Create the tables and sample data once, from your PC (PowerShell):

   ```powershell
   $env:DATABASE_URL = "<the Neon connection string>"
   npx prisma migrate deploy
   npx prisma db seed
   Remove-Item Env:DATABASE_URL
   ```

5. Deploy. `vercel.json` runs `/api/demo/reset` once a day around midnight India time.

On the demo, users, passwords and hospital settings cannot be changed, and visitors' IP addresses are not recorded. The reset refuses to run on a database that holds any other hospital. After a change to the database tables, run `migrate deploy` again.

## Develop

Needs Node.js 20 or newer.

```bash
npm install
docker compose up -d db
npx prisma migrate deploy
npm run dev                   # http://localhost:3003 (stop the app container first)
npm test && npm run typecheck && npm run lint
```

### End-to-end tests

Playwright drives a real browser through the main jobs: an OPD bill with print preview and cancelling it, an IPD stay from admission to refund, and the day-end close. They run against their own database, `clinicbill_e2e`, which is **emptied and refilled with demo data every run**. The scripts refuse any database whose name does not end in `_e2e`.

```bash
docker compose up -d db
npm run build
npm run e2e                   # uses clinicbill_e2e on the same PostgreSQL as DATABASE_URL
```

Set `E2E_DATABASE_URL` to use another PostgreSQL. GitHub Actions runs lint, type check, the tests, the Docker builds and the end-to-end tests on every push ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Licence

[MIT](LICENSE)
