# ClinicBill: OPD and IPD Billing Spec

Dec 13, 2026 · @Vikash

ClinicBill is a free, open-source billing system for small Indian hospitals, nursing homes and clinics: a rate list, OPD and IPD bills, advance and part payments, printed receipts, and daily collection reports, running on one PC with no internet.

## Build it in VS Code with Claude Code

Save this doc as `SPEC.md` in an empty folder, open the folder in VS Code, and paste the master prompt below into Claude Code. Then paste the phase prompts one at a time.

### One-time setup (about 20 minutes)

1. Install **Node.js 20 LTS** or newer, **Git**, and **Docker Desktop** (on Windows, turn on WSL 2 when Docker asks).
2. Create an empty folder called `clinicbill` and open it in VS Code (File > Open Folder).
3. Put this spec in the folder as `SPEC.md`: open the Export menu under this doc's title, choose Markdown, move the downloaded file into the folder and rename it `SPEC.md`.
4. Open Claude Code in VS Code (the Claude icon in the sidebar, or Ctrl+Esc / Cmd+Esc).
5. Paste the **master prompt**. When Claude Code asks to edit files or run commands, read the request and approve.
6. After each phase, run the app (`docker compose up -d` then open http://localhost:3003) and click around before pasting the next phase prompt.
7. Create an empty GitHub repo called `clinicbill` under your account and ask Claude Code: "push this to my GitHub repo \<url>". You need this for the Vercel step.

### Master prompt (paste first)

```
You are building ClinicBill, a free open-source OPD and IPD billing system
for small Indian hospitals and clinics. The complete spec is in SPEC.md in
this folder. Read the whole of SPEC.md before writing any code.

Rules for the whole project:
- Use exactly the tech stack in SPEC.md (Next.js 15 App Router + TypeScript,
  Tailwind + shadcn/ui, Prisma + PostgreSQL 16, Auth.js credentials,
  next-intl with English and Hindi, Zod, Vitest, Playwright, Docker Compose).
  Do not add paid services.
- The app runs on port 3003.
- Store all money as integer paise, never floats. Format as Indian rupees.
- Bills are never deleted. Cancelling keeps the bill and records a reason.
- Work in the phases listed in SPEC.md section "Build phases". Do only
  Phase 1 now, then stop and tell me how to run and check it.
- Commit to git after each phase with a clear message.
- Every API route checks the user's role on the server.
- Keep a DECISIONS.md file: whenever the spec is unclear, choose the
  simplest option, write it down there, and continue. Ask me only if a
  choice would change what the product does.

Start Phase 1 now.
```

### Phase prompts (paste one at a time, after checking the previous phase)

```
Phase 2: Do Phase 2 from SPEC.md (auth, roles, hospital settings, users,
service rate list with categories and CSV import). Add tests for role
checks. Stop and tell me how to check it.
```

```
Phase 3: Do Phase 3 from SPEC.md (patients, OPD bill screen, bill numbering,
discounts, payments, receipt print). Write the Vitest unit tests for bill
totals, discount rules, rounding, amount in words and financial-year
numbering first, then make them pass.
```

```
Phase 4: Do Phase 4 from SPEC.md (IPD admissions, running bill, advances,
daily room and nursing charges, interim bill, final bill and refund).
```

```
Phase 5: Do Phase 5 from SPEC.md (collection reports, day-end cash closing,
dues list, CSV and Tally-friendly export, audit log screen, backups,
retention job).
```

```
Phase 6: Do Phase 6 from SPEC.md (landing page at / exactly as specified,
demo mode for Vercel, Hindi translations for every screen, PWA install).
```

```
Phase 7: Do Phase 7 from SPEC.md (Playwright end-to-end tests, GitHub
Actions CI, README with 3-command install, ADMIN_GUIDE.md, seed demo data).
Run all tests and fix failures. Then give me a final checklist of what to
test by hand before showing it to a hospital.
```

### If something goes wrong

- Paste the exact error into Claude Code and say "fix this".
- If Docker will not start on Windows, ask Claude Code: "set up the project to run without Docker using a local PostgreSQL install".
- If a session gets long and slow, start a new Claude Code conversation and say: "Read SPEC.md and DECISIONS.md, check git log, and continue from the next unfinished phase".

## Publish the landing page on Vercel

The landing page is the public face of the product and lives at `/` in the same Next.js project. Vercel hosts it free. Patient and billing data never goes to Vercel: the public site runs in demo mode with fake data only.

1. Make sure the code is on GitHub (setup step 7 above).
2. Go to vercel.com, sign in with GitHub, click **Add New > Project**, and import the `clinicbill` repo.
3. Framework preset: Next.js (auto-detected). Leave build settings as they are.
4. Under **Environment Variables** add `DEMO_MODE=true`, `AUTH_SECRET` (any random 32-character string) and `DATABASE_URL` from a free Neon or Supabase Postgres database. Run `npx prisma migrate deploy` and the seed once against that database from your PC.
5. Click **Deploy**. In about two minutes you get a link like `clinicbill.vercel.app`.
6. Put that link in the GitHub repo description, the README, your resume and LinkedIn.
7. Every `git push` to the main branch redeploys the site automatically.

Demo mode rules, for Claude Code to enforce: show a banner "Demo with sample data, do not enter real patient details"; reset the demo database every night; block real SMS or email; use only invented patient names.

## Principles and tech stack

### Principles

- **Free and self-hosted:** MIT licence, one `docker compose up -d`, runs on a 2 GB RAM PC.
- **Works without internet** on the hospital LAN. Nothing leaves the building.
- **Money is exact:** integer paise everywhere, no floating point.
- **Nothing is deleted:** bills are cancelled with a reason and stay in the audit trail.
- **Hindi and English** from day one.
- **Privacy by design:** minimum patient data, role-based access, audit log, encrypted backups.

### Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 15 (App Router) + TypeScript (strict) + Tailwind CSS + shadcn/ui |
| Backend | Next.js route handlers and server actions; Zod validation on every input |
| Database | PostgreSQL 16 via Prisma ORM |
| Auth | Auth.js credentials (phone + password, bcrypt), roles on User |
| i18n | next-intl (en, hi); fonts Inter + Noto Sans Devanagari |
| Printing | Browser print with A4, A5 and 80 mm thermal CSS |
| Tests | Vitest (unit, API), Playwright (end to end) |
| Packaging | Dockerfile + docker-compose.yml: app, postgres, backup |
| CI | GitHub Actions: lint, typecheck, test, build image |
| Hosting (landing + demo) | Vercel + Neon free Postgres |

### Environment variables (.env.example)

| Name | Example | Purpose |
| --- | --- | --- |
| DATABASE\_URL | postgresql://clinicbill:change-me@db:5432/clinicbill | Database |
| AUTH\_SECRET | (random 32 bytes) | Session signing |
| APP\_URL | http://192.168.1.10:3003 | Links in receipts |
| DEMO\_MODE | false | true on Vercel: banner, nightly reset, fake data |
| RETENTION\_DAYS | 90 | Days before patient name and phone are anonymised on old bills (amounts are kept) |
| BACKUP\_PASSPHRASE | (strong passphrase) | Encrypts nightly backups |

## Product spec

### 1. Problem and evidence

- Small hospitals and clinics in India often bill on paper or in general-purpose spreadsheets. Errors in totals, lost duplicate receipts and unrecorded dues are common, and the day's cash is hard to reconcile.
- Rule 9(i) of the Clinical Establishments (Central Government) Rules, 2012 requires every clinical establishment to display the rates charged for each type of service and the facilities available, in the local language and English. The Health Minister restated this in a Lok Sabha reply reported on 11 Dec 2025 ([Medical Dialogues](https://medicaldialogues.in/amp/news/health/hospital-diagnostics/mandatory-display-of-charges-by-private-hospitals-under-clinical-establishments-act-mos-health-160239)). A single rate list that drives both billing and the printed rate board makes this easy.
- IRDAI's master circular of May 2024 asks insurers to decide cashless authorisation within one hour and final discharge authorisation within three hours ([ThePrint, 30 May 2024](https://theprint.in/economy/cashless-claims-within-an-hour-and-discharge-from-hospital-in-3-hours-says-irdais-master-circular/2107998)). Hospitals that can produce a clean, itemised interim and final bill quickly benefit most.
- **The gap:** paid hospital software is built for large hospitals. Small hospitals need a simple, free, offline tool that prints a correct bill in under a minute.

### 2. Users

| Role | What they do |
| --- | --- |
| Billing clerk (CLERK) | Creates OPD bills, collects payments, prints receipts |
| Cashier / accountant (ACCOUNTS) | Day-end cash closing, refunds, reports, exports |
| Admin (ADMIN) | Rate list, users, hospital settings, discount limits |
| Doctor (DOCTOR, optional) | Sees own consultation counts only |

### 3. Features

**MVP**

- Rate list: services with category, rate, GST flag (default no GST on clinical services), active flag; CSV import and export; printable rate board in English and Hindi.
- Patient search by phone or UHID; create patient in 3 fields.
- OPD bill: pick services, quantity, discount (rupees or percent, capped per role), payment mode (cash, UPI, card, insurance/TPA, credit), amount in words, print on A4, A5 or 80 mm thermal.
- Bill numbers per financial year: `CB/2026-27/0001`, no gaps, reset on 1 April.
- IPD: admit patient, bed and daily room and nursing charges added automatically, advance deposits, interim bill, final bill with advances adjusted, refund slip.
- Part payments and a dues list with one-click collect.
- Cancel bill with mandatory reason; cancelled bills stay visible and are excluded from totals.
- Reports: daily collection by payment mode, by category and by doctor; dues ageing; day-end cash closing with expected vs counted cash.
- CSV export for accountants. Audit log of every create, edit, cancel and refund.

**Later (v2+, do not build now)**

- GST invoices, TPA claim file packs, pharmacy billing link to StockSafe, WhatsApp receipts, package/rate-card tariffs per insurer.

### 4. Data model

| Table | Fields |
| --- | --- |
| Hospital | id, name, address, phone, registration\_no, gstin?, logo\_url, bill\_footer, settings JSON |
| User | id, name, phone (unique), password\_hash, role (ADMIN, CLERK, ACCOUNTS, DOCTOR), active |
| Patient | id, uhid (unique), name, phone, age, sex, address?, created\_at, anonymised |
| Service | id, name\_en, name\_hi, category, rate\_paise, active |
| Admission | id, patient\_id, admitted\_at, discharged\_at?, bed\_label, ward\_type, doctor\_id?, status (ADMITTED, DISCHARGED) |
| Bill | id, bill\_no (unique), fy, kind (OPD, IPD\_INTERIM, IPD\_FINAL), patient\_id, admission\_id?, doctor\_id?, subtotal\_paise, discount\_paise, total\_paise, status (ACTIVE, CANCELLED), cancel\_reason?, created\_by, created\_at |
| BillItem | id, bill\_id, service\_id?, name, category, rate\_paise, qty, amount\_paise |
| Payment | id, bill\_id?, admission\_id?, kind (PAYMENT, ADVANCE, REFUND), mode, amount\_paise, received\_by, at, ref? |
| DayClose | id, date, expected\_cash\_paise, counted\_cash\_paise, closed\_by, note |
| AuditLog | id, actor\_user\_id, action, entity, entity\_id, at, ip, meta JSON |

Rules:

- Bill number is assigned in one transaction with a lock on a per-financial-year counter, so numbers never repeat or skip.
- Discount over the role's limit needs an ADMIN override recorded in the audit log.
- A payment cannot exceed the balance unless it is marked ADVANCE.
- Edits after printing are not allowed: cancel and re-issue.

### 5. Architecture

One Next.js app with server-rendered screens and route handlers. All money maths lives in `src/lib/money.ts` and `src/lib/billing.ts` as pure functions covered by unit tests. Prisma transactions wrap every bill and payment write. A nightly job anonymises old patient names and phones and writes an encrypted `pg_dump`.

### 6. Screens

1. Login (phone + password, language toggle).
2. New OPD bill: patient search, service picker with search, totals, pay and print.
3. Bills list with filters and status; reprint, cancel, collect due.
4. IPD: admissions list, admit form, running bill, advance, interim, discharge and final bill.
5. Rate list and rate board print.
6. Day-end close.
7. Reports and CSV export; audit log viewer.
8. Admin: users, hospital settings, discount limits.

### 7. APIs (JSON, Zod-validated)

| Method and path | Purpose | Who |
| --- | --- | --- |
| POST /api/auth/\[...nextauth\] | Log in / out | public |
| GET, POST, PATCH /api/services | Rate list | read: all; write: ADMIN |
| GET, POST /api/patients | Search and create | CLERK, ADMIN |
| POST /api/bills | Create bill with items and payments | CLERK, ADMIN |
| POST /api/bills/:id/cancel | Cancel with reason | CLERK (own, same day), ADMIN |
| POST /api/bills/:id/payments | Collect due or advance | CLERK, ACCOUNTS |
| POST /api/admissions, /:id/discharge | IPD flow | CLERK, ADMIN |
| POST /api/day-close | Close the day | ACCOUNTS, ADMIN |
| GET /api/reports/collection?from&to | Collection report | ACCOUNTS, ADMIN |
| GET /api/export/bills.csv?from&to | CSV | ACCOUNTS, ADMIN |

Errors return `{ error: { code, message } }` with HTTP 400, 401, 403, 404, 409 or 429.

### 8. Security and privacy

- Personal data: name, phone, age, sex, optional address. No diagnosis or clinical notes.
- Under India's Digital Personal Data Protection Act 2023 the hospital is the data fiduciary. ClinicBill supports it with a consent notice at registration (stored with version), minimum data, auto-anonymisation after RETENTION\_DAYS, per-patient export and delete on request, and an audit log.
- bcrypt (cost 12), httpOnly secure cookies, server-side role checks on every route, rate limits on login, security headers.
- Nightly encrypted backup kept 14 days. HTTPS through Caddy (optional compose service).

### 9. Deployment

- **Hospital PC:** Windows or Ubuntu with Docker Desktop, 2 GB RAM. `git clone`, `cp .env.example .env`, `docker compose up -d`, then `docker compose exec app npx prisma db seed` for demo data. Open `http://<server-ip>:3003`.
- **Landing page and demo:** Vercel with `DEMO_MODE=true` (see the Vercel section above).
- **Seed:** demo hospital, 40 services in 6 categories, 1 admin, 2 clerks, 1 accountant, 60 sample bills.

### 10. Testing and acceptance

- Unit: totals, percent and rupee discounts, rounding to paise, amount in words (Indian numbering), financial-year numbering at 31 March and 1 April, advance adjustment, refund maths.
- API: every route for each role, allowed and forbidden.
- End to end (Playwright): create OPD bill and print preview; IPD admit, advance, interim and final bill; cancel with reason; day-end close.
- **Done means:** all tests pass in CI, `docker compose up -d` works on a clean machine, bills reconcile to the paisa in reports, every screen works in Hindi, Lighthouse 90+ on the landing page.

### 11. Landing page (at `/`)

- **Hero:** "Correct bills in under a minute." Sub: "Free, offline billing for small hospitals and clinics. OPD, IPD, advances and day-end closing." Buttons: Try the live demo, Install free. Visual: mock receipt with amount in words.
- **The problem:** paper bills and spreadsheet errors; rate display rule and fast insurer deadlines, with the source links in section 1.
- **How it works:** pick services, take payment, print receipt.
- **Features grid:** rate list, OPD and IPD, advances and refunds, dues, day-end close, Hindi + English, CSV export.
- **For whom:** small hospitals, nursing homes, polyclinics, dental and eye clinics.
- **Privacy:** "Runs on your own computer. No data leaves your clinic."
- **Install:** 3 commands in a code box and a link to ADMIN\_GUIDE.md.
- **FAQ:** Is it really free? Does it need internet? Is it GST ready? Can it print on thermal paper?
- **Footer:** GitHub link, MIT licence, contact email placeholder.
- **Design:** teal `#0F766E` and white, Inter / Noto Sans Devanagari, large type, mobile-first.

### 12. Build phases

1. Scaffold Next.js + TypeScript + Tailwind + shadcn/ui, Prisma schema from section 4, Docker Compose, seed, health check.
2. Auth, roles, settings, users, rate list with CSV import.
3. Patients, OPD billing, bill numbers, discounts, payments, receipt printing with unit tests.
4. IPD admissions, running bill, advances, interim and final bill, refunds.
5. Reports, day-end close, dues list, CSV export, audit log, backups, retention job.
6. Landing page, demo mode, Hindi translations, PWA.
7. Playwright tests, GitHub Actions CI, README, ADMIN\_GUIDE.md, final polish.
