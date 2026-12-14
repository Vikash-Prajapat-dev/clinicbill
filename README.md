# ClinicBill

Free, open-source OPD and IPD billing for small Indian hospitals and clinics. Runs on one PC, with no internet.

**Status:** Phase 1 of 7 (scaffold, database, demo data). There are no sign-in or billing screens yet. See [SPEC.md](SPEC.md) and [DECISIONS.md](DECISIONS.md).

## Run it

Needs Docker Desktop (and internet the first time, to build).

```bash
cp .env.example .env          # then change every "change-me"
docker compose up -d --build
docker compose exec app npx prisma db seed
```

Open http://localhost:3003. Health check: http://localhost:3003/api/health.

Demo logins (usable from Phase 2), password `ClinicBill@123`:

| Role | Phone |
| --- | --- |
| Admin | 9000000001 |
| Clerk | 9000000002, 9000000003 |
| Accounts | 9000000004 |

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
