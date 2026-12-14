# ClinicBill

Free, open-source OPD and IPD billing for small Indian hospitals and clinics. Runs on one PC, with no internet.

**Status:** Phase 5 of 7 (sign-in, roles, users, hospital settings, rate list, patients, OPD bills, payments and receipts, IPD admissions, advances, interim and final bills, refunds, collection reports, day-end cash closing, dues, CSV and Tally export, audit log, backups, retention). The demo mode and the offline guide are not built yet. See [SPEC.md](SPEC.md) and [DECISIONS.md](DECISIONS.md).

## Run it

Needs Docker Desktop (and internet the first time, to build).

```bash
cp .env.example .env          # then change every "change-me"
docker compose up -d --build
docker compose exec app npx prisma db seed    # demo data only
```

Open http://localhost:3003. Health check: http://localhost:3003/api/health.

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

## Develop

Needs Node.js 20 or newer.

```bash
npm install
docker compose up -d db
npx prisma migrate deploy
npm run dev                   # http://localhost:3003 (stop the app container first)
npm test && npm run typecheck && npm run lint
```

## Licence

[MIT](LICENSE)
