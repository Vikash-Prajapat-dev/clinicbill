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

## Phase 2

### Sign-in and roles
- Auth.js v5 (still labelled beta, but the version built for the App Router), with a 12-hour session, about one working shift.
- One table of permissions, `src/lib/auth/permissions.ts`, drives pages, menus and API routes. A test fails if an API route is added without a role test in `api-roles.test.ts`.
- The user is re-read from the database on every request, so deactivation and role changes apply at once. `users.session_version` (not in section 4) ends old sessions after a password reset or deactivation.
- Five wrong passwords lock that mobile number for 15 minutes. The count is kept in memory: it clears on restart, and someone on the LAN can lock a colleague out for 15 minutes. On Vercel each instance counts separately.
- Cookies are httpOnly and SameSite=Lax. They are marked Secure only over HTTPS; plain HTTP on the hospital LAN could not sign in otherwise. Use HTTPS (section 8, optional Caddy) to get Secure cookies.
- Writes from another origin are refused, so another web app on the same PC cannot use a signed-in session.
- The Content Security Policy allows inline scripts, which Next.js needs without per-request nonces.

### Users and settings
- An admin cannot change their own role, status or password on the Users screen, so one active admin always remains. Everyone changes their own password under My account (not in the spec; needed because demo passwords are public).
- Users are deactivated, never deleted. A mobile number cannot be changed after the user is created.
- `npm run create-admin` makes the first admin on a real install, because the seed adds sample bills that can never be deleted.
- Discount limits are stored for clerks and admins. They are enforced when billing arrives in Phase 3.
- The logo address is stored but not yet shown.

### Rate list
- Services are deactivated, never deleted.
- CSV import matches on category plus English name, ignoring capitals. It previews first, imports all rows or none, and removes nothing. A blank `gst` or `active` keeps the current value.
- CSV is read and written as UTF-8. Cells that a spreadsheet would run as a formula are prefixed with an apostrophe.
- Categories are free text in one language. The rate board shows Hindi for the six standard categories and shows others as typed.
- New screens already have English and Hindi. Server messages that carry field or CSV row detail stay in English; Phase 6 reviews translations.
- Lists are not paginated; the rate list and staff of a small hospital fit on one page.

## Phase 3

### Scope
- The bills list, cancelling and collecting a due are built here, because a billing counter cannot work without them. The separate dues list with one-click collect stays in Phase 5.

### Patients
- "3 fields" is name, mobile number and age/sex. Sex sits beside age. Address is accepted by the API but not asked on screen.
- Registering needs a tick that the patient was told what is kept. The notice version and time are stored.
- Search is by the start of a mobile number or UHID. Several patients may share one number (families).

### Bills and money
- Prices are always taken from the rate list on the server. If a rate changed while the bill was on screen, saving is refused and the new total shown.
- A percent discount may have two decimals and rounds half a paisa up. Totals are not rounded to whole rupees.
- A clerk over their limit needs an admin's mobile number and password on the bill screen. It is checked on the server, the audit log names the admin, and five wrong tries block that clerk's approvals for 15 minutes. The admin limit is the ceiling for everyone.
- **Cancelling a paid bill records the money as returned**, in the same payment modes, so that cancel and re-issue does not count the same cash twice. The receipt shows the return.
- A credit bill is a bill with no payment. Part payment is one payment below the total.
- As in the spec's API table, clerks and accounts collect dues. Admins take money on new bills but not against dues.
- The doctor on a bill is optional and lists users with the Doctor role.

### Receipts
- Printed through the browser. The paper size (A4, A5, 80 mm) is remembered on each PC. For 80 mm, the printer driver sets the roll length.
- A receipt follows the screen language, including the amount in words. Hindi service names are copied onto the bill (`bill_items.name_hi`, not in section 4). Bills made before this show English names.
- Patient and staff names, the cancel reason and the footer print as typed.

## Phase 4

### Days and daily charges
- A day is charged for each midnight (India time) between admission and discharge, and at least one. Admitted on the 10th, discharged on the 12th: two days, whatever the hour.
- The room and nursing charges are picked at admission from the "Room and nursing" services, and their rates are copied onto the admission. A later rate change does not reprice the stay.
- Daily charges are worked out from the dates when the bill is shown or made, so no nightly job can miss a day.
- The admission time can be set up to 30 days back, for a patient entered the next morning.
- One patient has one open admission, and one bed holds one patient.
- There is no ward transfer yet: the daily rate chosen at admission runs for the whole stay.

### Charges and bills
- Services added during a stay are kept in `admission_charges` (not in section 4). A charge added by mistake is marked removed, never deleted.
- An interim bill is a numbered snapshot of the stay so far. It takes no payment, is not a due, and **reports must leave it out of totals** (Phase 5).
- A final bill follows the same discount limits and admin approval as an OPD bill.

### Advances and refunds
- Money taken during a stay is an advance on the admission. The final bill adopts the advances; the rest is collected at discharge or left as a due.
- As in the spec's API table, clerks and accounts take advances. As in its roles table, only accounts and admins give refunds, and only of the whole excess.
- **Cancelling a final bill leaves the money on the admission**, to count against the bill issued again. This differs from OPD, where cancelling records a return. The patient stays discharged and no days are added.
- Advance receipts and refund slips carry a short reference, not a running number.
- An admission cannot be cancelled. One made by mistake is closed by discharging it, with an admin's full discount.

## Phase 5

### Reports and closing
- Money is counted on the day it moved (refunds subtract). Billing by category and doctor is counted on the day the bill was made, live bills only, no interim bills. The two totals differ whenever something is on credit or was an advance.
- One closing per day, and it is final. A difference between expected and counted cash needs a note. Opening change in the drawer is not tracked.
- Cash taken after a day is closed is shown on that day's closing as not counted.
- "Collect" on the Dues screen takes the whole balance; a part payment is taken on the bill.

### Export
- The Bills CSV has patient names and UHIDs, no mobile numbers. Every export is written to the audit log.
- The Tally file is a double-entry list (bills, cancellations as credit notes, receipts and refunds) with a ledger per category. It is a CSV for the accountant to map and import; **it has not been tried in Tally**.

### Backups
- A separate small container runs `pg_dump` and encrypts with GnuPG (AES-256, passphrase from `.env`). A missing or weak passphrase stops backups rather than writing readable patient data.

### Retention
- Runs a minute after the app starts and every six hours, not at a fixed night hour, because a clinic PC is often off at night.
- It keeps anyone admitted, owing, owed, or with advance money not yet billed. UHID, age, sex, bills and amounts stay.
- Reasons typed when cancelling a bill stay in the audit log and may contain a name; the screen cannot stop that.
- Export or deletion of one patient's data on request (section 8) is not in any phase and is not built.

## Phase 7

- End-to-end tests run against their own database (`clinicbill_e2e`, or `E2E_DATABASE_URL`) that is emptied and reseeded every run with `prisma migrate reset`. The script refuses a database whose name does not end in `_e2e`. Prisma asks for the user's consent when an AI agent runs that command; a person running `npm run e2e` is not asked.
- The tests drive the app in its normal (not demo) mode, with the seed logins, on port 3020 so they never touch a running install on 3003.
- The tests cover the four journeys the spec names, plus sign-in, role and Hindi checks. They do not test other browsers, phones or printing on real paper.
- CI runs on every push and pull request. It has not yet run on GitHub: there is no remote.
- "`docker compose up -d` on a clean machine" is untested here. The image builds and the stack has run on this PC, but not on a machine that has never seen it.
- The admin guide is written for a non-programmer. It tells a hospital to use `create-admin`, not the seed, for real use.

## Known issues
- A React hydration warning (#418) appears now and then in the production build, seen on the running-bill and Bills pages in automated loads (roughly one load in fifty). The pages worked each time. It is not specific to IPD; the cause is not yet known.
- `npm audit` reports high-severity advisories in `deepmerge-ts` and `effect`, pulled in by the Prisma command-line tool. It only reads this project's own config, never user input. The fix is a major Prisma upgrade; revisit before release.

## Phase 6

### Landing page
- "Try the live demo" goes to the sign-in page, which on the demo has one-click buttons for each role. On a real install the same button leads to a normal sign-in.
- The repository address (`src/lib/site.ts`) is assumed from the git user name, and the footer has no contact address (the owner chose not to publish one, overriding the spec's placeholder).

### Demo mode
- Visitors share the logins, so users, passwords and hospital settings are locked, there is no sign-in lockout, and no IP address is stored. Visitors can still add patients, bills and rates until the nightly reset.
- The reset empties every table and seeds again. It runs only with `DEMO_MODE=true` and only when every hospital in the database is the demo hospital (or the database has no hospital and no users). It is protected by `CRON_SECRET`, not by a role, because Vercel's scheduler has no account.
- The app sends no SMS or email at all, so there is nothing to block.

### Hindi
- Names, service names and other data appear as typed. The printed rate board stays bilingual in both languages.
- The details column of the audit log shows the stored record with its technical field names.
- The Hindi text has not been reviewed by a native reader.

### Install as an app
- The service worker stores only a "cannot reach the server" page. No screens or patient data are cached on the device.
- The app manifest (name, description) is in English only.
- HTTPS is an optional Docker Compose profile using Caddy's own certificate authority; a clinic on one PC does not need it.
