# Decisions

Where [SPEC.md](SPEC.md) is silent or unclear, the simplest option was chosen and recorded here.

## Phase 1

### Stack
- **npm** as the package manager. **Node 22** in Docker (spec: 20 or newer).
- **Prisma 6**, not 7 or later: it needs no driver adapter or extra config file.
- shadcn/ui components import `cn` and `radix-ui`, as the current shadcn CLI generates them.
- Fonts come from the `@fontsource-variable` packages, so nothing is fetched from Google at build or run time.
- next-intl is wired from the start, with the language taken from a `locale` cookie (default English). The language toggle comes with the login screen in Phase 2; full Hindi coverage is Phase 6.
- Auth.js is added in Phase 2, Playwright in Phase 7.
- The spec file was renamed from `Spec.md` to `SPEC.md`, the name the spec itself uses (matters on Linux).

### Data model (additions to section 4)
- `counters` table: one locked row per financial year (and one for UHIDs), as the bill-numbering rule requires.
- `services.gst_applicable` (default false): section 3 asks for a GST flag.
- `patients.consent_version` and `consent_at`: section 8 asks for consent stored with its version.
- "Credit" is not a payment mode. A credit bill is a bill with no payment; its balance is the due.
- Money columns are PostgreSQL `integer` paise, so a single amount can be at most about Rs 2.14 crore. Enough for a small hospital, and it avoids BigInt in JSON.
- Database checks enforce the money rules, and triggers block `DELETE` on bills, bill items, payments and the audit log. A demo reset (Phase 6) must use `TRUNCATE`.
- Timestamps are stored in UTC. The financial year is worked out in India Standard Time.

### Running
- Compose has `db` and `app` only. The `backup` service arrives with backups in Phase 5.
- PostgreSQL is published on `127.0.0.1:5435`, for development on the same PC only.
- Compose refuses to start without `POSTGRES_PASSWORD` in `.env`, so no install runs on a default database password.
- Migrations run automatically when the app container starts.
- `GET /api/health` is the one route with no role check: Docker calls it, and it returns no hospital data. It answers 503 if the database is down.

### Seed
- Four users, as section 9 lists (no doctor). The default demo password is `ClinicBill@123`; set `SEED_PASSWORD` to override it.
- The seed does nothing if any user already exists.

## Known issues
- `npm audit` reports high-severity advisories in `deepmerge-ts` and `effect`, pulled in by the Prisma command-line tool. It only reads this project's own config, never user input. The fix is a major Prisma upgrade; revisit before release.
