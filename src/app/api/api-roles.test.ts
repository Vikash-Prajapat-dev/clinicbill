/** Role checks for every API route: who gets through, and who is refused without any write. */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_ROLES } from "@/lib/auth/permissions";
import { istDate } from "@/lib/billing";

const { session, db, writes } = vi.hoisted(() => {
  const writes = {
    serviceCreate: vi.fn(),
    serviceCreateMany: vi.fn(),
    serviceUpdate: vi.fn(),
    userCreate: vi.fn(),
    userUpdate: vi.fn(),
    hospitalUpdate: vi.fn(),
    auditCreate: vi.fn(),
    patientCreate: vi.fn(),
    billCreate: vi.fn(),
    billUpdate: vi.fn(),
    paymentCreate: vi.fn(),
    paymentUpdateMany: vi.fn(),
    admissionCreate: vi.fn(),
    admissionUpdate: vi.fn(),
    chargeCreate: vi.fn(),
    chargeUpdateMany: vi.fn(),
    dayCloseCreate: vi.fn(),
  };
  const db = {
    user: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: writes.userCreate, update: writes.userUpdate },
    patient: { findMany: vi.fn(), findUnique: vi.fn(), create: writes.patientCreate },
    bill: { findUnique: vi.fn(), findMany: vi.fn(), create: writes.billCreate, update: writes.billUpdate },
    payment: { findMany: vi.fn(), create: writes.paymentCreate, updateMany: writes.paymentUpdateMany },
    admission: { findUnique: vi.fn(), findFirst: vi.fn(), create: writes.admissionCreate, update: writes.admissionUpdate },
    admissionCharge: { create: writes.chargeCreate, updateMany: writes.chargeUpdateMany },
    dayClose: { findUnique: vi.fn(), create: writes.dayCloseCreate },
    $queryRaw: vi.fn(),
    service: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: writes.serviceCreate,
      createMany: writes.serviceCreateMany,
      update: writes.serviceUpdate,
    },
    hospital: { findFirst: vi.fn(), create: vi.fn(), update: writes.hospitalUpdate },
    auditLog: { create: writes.auditCreate },
    $transaction: vi.fn(),
  };
  return { session: vi.fn(), db, writes };
});

vi.mock("@/auth", () => ({ auth: session }));
vi.mock("@/lib/db", () => ({ db }));

import * as account from "./account/password/route";
import * as advancesRoute from "./admissions/[id]/advances/route";
import * as chargesRoute from "./admissions/[id]/charges/route";
import * as dischargeRoute from "./admissions/[id]/discharge/route";
import * as interimRoute from "./admissions/[id]/interim/route";
import * as admissions from "./admissions/route";
import * as refundsRoute from "./bills/[id]/refunds/route";
import * as cancelRoute from "./bills/[id]/cancel/route";
import * as paymentsRoute from "./bills/[id]/payments/route";
import * as bills from "./bills/route";
import * as dayCloseRoute from "./day-close/route";
import * as billsExportRoute from "./export/bills.csv/route";
import * as tallyExportRoute from "./export/tally.csv/route";
import * as patients from "./patients/route";
import * as collectionRoute from "./reports/collection/route";
import * as services from "./services/route";
import * as exportRoute from "./services/export/route";
import * as importRoute from "./services/import/route";
import * as settings from "./settings/route";
import * as users from "./users/route";

type Role = (typeof ALL_ROLES)[number];
type Handler = (request: Request) => Promise<Response>;

const PASSWORD = "Current-pass-1";
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

const service = {
  id: "s1",
  nameEn: "ECG",
  nameHi: "ईसीजी",
  category: "Radiology",
  ratePaise: 20000,
  gstApplicable: false,
  active: true,
};
const hospital = {
  name: "Demo",
  address: "1 Road",
  phone: "0140",
  registrationNo: "X/1",
  gstin: "",
  logoUrl: "",
  billFooter: "",
  discountLimitPercent: { CLERK: 10, ADMIN: 100 },
};
const csv = "category,name_en,name_hi,rate\nLaboratory,CBC,सीबीसी,250";

type Case = {
  route: string;
  method: "GET" | "POST" | "PATCH";
  handler: Handler;
  allowed: readonly Role[];
  body?: unknown;
  query?: string;
  /** Data only this route needs. */
  arrange?: () => void;
};

const storedBill = (payments: { kind: string; amountPaise: number }[] = []) => ({
  id: "b1",
  billNo: "CB/2026-27/0001",
  status: "ACTIVE",
  createdById: "me",
  createdAt: new Date(),
  totalPaise: 20000,
  payments,
});

const ADMIN_ONLY = ["ADMIN"] as const;
const COUNTER = ["ADMIN", "CLERK"] as const;
const MONEY = ["ADMIN", "ACCOUNTS"] as const;
const today = istDate(new Date());
const billContext = { params: Promise.resolve({ id: "b1" }) };
const admissionContext = { params: Promise.resolve({ id: "a1" }) };
const onAdmission =
  (handler: (request: Request, context: typeof admissionContext) => Promise<Response>): Handler =>
  (request) =>
    handler(request, admissionContext);

const room = { ...service, id: "room", category: "Room and nursing" };

const CASES: Case[] = [
  {
    route: "admissions",
    method: "POST",
    handler: admissions.POST,
    allowed: COUNTER,
    body: { patientId: "p1", bedLabel: "G-1", roomServiceId: "room" },
    arrange: () => db.service.findMany.mockResolvedValue([room]),
  },
  {
    route: "admissions/[id]/advances",
    method: "POST",
    handler: onAdmission(advancesRoute.POST),
    allowed: ["CLERK", "ACCOUNTS"],
    body: { mode: "CASH", amountPaise: 5000 },
  },
  {
    route: "admissions/[id]/charges",
    method: "POST",
    handler: onAdmission(chargesRoute.POST),
    allowed: COUNTER,
    body: { serviceId: "room", qty: 1 },
  },
  {
    route: "admissions/[id]/charges",
    method: "PATCH",
    handler: onAdmission(chargesRoute.PATCH),
    allowed: COUNTER,
    body: { chargeId: "c1" },
  },
  { route: "admissions/[id]/interim", method: "POST", handler: onAdmission(interimRoute.POST), allowed: COUNTER, body: {} },
  {
    route: "admissions/[id]/discharge",
    method: "POST",
    handler: onAdmission(dischargeRoute.POST),
    allowed: COUNTER,
    body: { expectedTotalPaise: 20000 },
  },
  {
    route: "bills/[id]/refunds",
    method: "POST",
    handler: (request) => refundsRoute.POST(request, billContext),
    allowed: ["ADMIN", "ACCOUNTS"],
    body: { mode: "CASH" },
    arrange: () => db.bill.findUnique.mockResolvedValue(storedBill([{ kind: "ADVANCE", amountPaise: 30000 }])),
  },
  { route: "services", method: "GET", handler: services.GET, allowed: ALL_ROLES },
  {
    route: "services",
    method: "POST",
    handler: services.POST,
    allowed: ADMIN_ONLY,
    body: { nameEn: "CBC", nameHi: "सीबीसी", category: "Laboratory", ratePaise: 25000 },
  },
  { route: "services", method: "PATCH", handler: services.PATCH, allowed: ADMIN_ONLY, body: { id: "s1", active: false } },
  { route: "services/import", method: "POST", handler: importRoute.POST, allowed: ADMIN_ONLY, body: { csv, dryRun: false } },
  { route: "services/export", method: "GET", handler: exportRoute.GET, allowed: ALL_ROLES },
  { route: "users", method: "GET", handler: users.GET, allowed: ADMIN_ONLY },
  {
    route: "users",
    method: "POST",
    handler: users.POST,
    allowed: ADMIN_ONLY,
    body: { name: "New", phone: "9000000009", password: "Password-9", role: "CLERK" },
  },
  { route: "users", method: "PATCH", handler: users.PATCH, allowed: ADMIN_ONLY, body: { id: "other", active: false } },
  { route: "settings", method: "GET", handler: settings.GET, allowed: ADMIN_ONLY },
  { route: "settings", method: "PATCH", handler: settings.PATCH, allowed: ADMIN_ONLY, body: hospital },
  {
    route: "account/password",
    method: "POST",
    handler: account.POST,
    allowed: ALL_ROLES,
    body: { currentPassword: PASSWORD, newPassword: "Another-pass-2" },
  },
  { route: "patients", method: "GET", handler: patients.GET, allowed: COUNTER, query: "?q=900" },
  {
    route: "patients",
    method: "POST",
    handler: patients.POST,
    allowed: COUNTER,
    body: { name: "Test", phone: "9000000100", age: 30, sex: "FEMALE", consent: true },
  },
  {
    route: "bills",
    method: "POST",
    handler: bills.POST,
    allowed: COUNTER,
    body: { patientId: "p1", items: [{ serviceId: "s1", qty: 1 }], expectedTotalPaise: 20000 },
  },
  {
    route: "bills/[id]/cancel",
    method: "POST",
    handler: (request) => cancelRoute.POST(request, billContext),
    allowed: COUNTER,
    body: { reason: "Wrong patient" },
  },
  {
    route: "bills/[id]/payments",
    method: "POST",
    handler: (request) => paymentsRoute.POST(request, billContext),
    allowed: ["CLERK", "ACCOUNTS"],
    body: { mode: "CASH", amountPaise: 5000 },
  },
  { route: "reports/collection", method: "GET", handler: collectionRoute.GET, allowed: MONEY, query: `?from=${today}&to=${today}` },
  { route: "export/bills.csv", method: "GET", handler: billsExportRoute.GET, allowed: MONEY, query: `?from=${today}&to=${today}` },
  { route: "export/tally.csv", method: "GET", handler: tallyExportRoute.GET, allowed: MONEY, query: `?from=${today}&to=${today}` },
  {
    route: "day-close",
    method: "POST",
    handler: dayCloseRoute.POST,
    allowed: MONEY,
    body: { date: today, expectedCashPaise: 0, countedCashPaise: 0 },
  },
];

function signedInAs(role: Role, record: { active?: boolean; sessionVersion?: number } = {}) {
  session.mockResolvedValue({ user: { id: "me", sessionVersion: 0 } });
  db.user.findUnique.mockResolvedValue({
    id: "me",
    name: "Me",
    role,
    active: true,
    sessionVersion: 0,
    passwordHash,
    ...record,
  });
}

function call({ handler, method, body, query = "" }: Case, headers: Record<string, string> = {}) {
  return handler(
    new Request(`http://clinic.local:3003/api/x${query}`, {
      method,
      headers: { host: "clinic.local:3003", "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

const expectNoWrites = () => {
  for (const write of Object.values(writes)) expect(write).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
  db.user.findMany.mockResolvedValue([]);
  db.service.findMany.mockResolvedValue([service]);
  db.service.findFirst.mockResolvedValue(null);
  db.service.findUnique.mockResolvedValue(service);
  db.hospital.findFirst.mockResolvedValue({ id: "h1", settings: {} });
  writes.serviceCreate.mockResolvedValue({ ...service, id: "s2" });
  writes.userCreate.mockResolvedValue({ id: "u2" });
  writes.userUpdate.mockResolvedValue({ id: "other" });
  writes.hospitalUpdate.mockResolvedValue({ id: "h1" });
  db.$queryRaw.mockResolvedValue([{ value: 1 }]);
  db.patient.findMany.mockResolvedValue([]);
  db.bill.findMany.mockResolvedValue([]);
  db.payment.findMany.mockResolvedValue([]);
  db.dayClose.findUnique.mockResolvedValue(null);
  writes.dayCloseCreate.mockResolvedValue({ id: "d1" });
  db.patient.findUnique.mockResolvedValue({ id: "p1" });
  writes.patientCreate.mockResolvedValue({ id: "p1", uhid: "UH000001" });
  writes.billCreate.mockResolvedValue({ id: "b1", billNo: "CB/2026-27/0001" });
  db.bill.findUnique.mockResolvedValue(storedBill());
  db.admission.findFirst.mockResolvedValue(null);
  db.admission.findUnique.mockResolvedValue({
    id: "a1",
    patientId: "p1",
    doctorId: null,
    status: "ADMITTED",
    admittedAt: new Date(),
    dischargedAt: null,
    roomServiceId: "room",
    wardType: "Ward",
    wardTypeHi: null,
    roomRatePaise: 20000,
    nursingServiceId: null,
    nursingName: null,
    nursingNameHi: null,
    nursingRatePaise: null,
    charges: [],
    bills: [],
    payments: [],
  });
  writes.admissionCreate.mockResolvedValue({ id: "a1" });
  writes.chargeCreate.mockResolvedValue({ id: "c1" });
  writes.chargeUpdateMany.mockResolvedValue({ count: 1 });
  writes.paymentCreate.mockResolvedValue({ id: "pay-1" });
});

afterAll(() => vi.restoreAllMocks());

describe.each(CASES)("$method /api/$route", (testCase) => {
  it.each(ALL_ROLES)("%s", async (role) => {
    signedInAs(role);
    testCase.arrange?.();
    const response = await call(testCase);

    if (testCase.allowed.includes(role)) {
      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(300);
    } else {
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
      expectNoWrites();
    }
  });

  it.each([
    ["no session", () => session.mockResolvedValue(null)],
    ["a deactivated user", () => signedInAs("ADMIN", { active: false })],
    ["a session ended by a password reset", () => signedInAs("ADMIN", { sessionVersion: 1 })],
  ])("refuses %s", async (_label, arrange) => {
    arrange();
    const response = await call(testCase);
    expect(response.status).toBe(401);
    expectNoWrites();
  });

  it.runIf(testCase.method !== "GET")("refuses a cross-site write", async () => {
    signedInAs("ADMIN");
    const response = await call(testCase, { origin: "http://clinic.local:3000" });
    expect(response.status).toBe(403);
    expectNoWrites();
  });
});

describe("demo mode keeps the shared logins working", () => {
  const locked = ["users", "settings", "account/password"];
  const changes = CASES.filter((c) => c.method !== "GET" && locked.includes(c.route));

  it("covers all four changes", () => expect(changes).toHaveLength(4));

  it.each(changes)("refuses $method /api/$route, even to an admin", async (testCase) => {
    vi.stubEnv("DEMO_MODE", "true");
    signedInAs("ADMIN");
    const response = await call(testCase);
    vi.unstubAllEnvs();
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "DEMO_LOCKED" } });
    expectNoWrites();
  });
});

describe("admin safety", () => {
  it.each([{ role: "CLERK" }, { active: false }, { password: "Password-9" }])(
    "an admin cannot change their own %o",
    async (change) => {
      signedInAs("ADMIN");
      const response = await call({ route: "users", method: "PATCH", handler: users.PATCH, allowed: ADMIN_ONLY, body: { id: "me", ...change } });
      expect(response.status).toBe(400);
      expectNoWrites();
    },
  );

  it("never selects password hashes when listing users", async () => {
    signedInAs("ADMIN");
    await call({ route: "users", method: "GET", handler: users.GET, allowed: ADMIN_ONLY });
    expect(db.user.findMany.mock.calls[0]?.[0].select).not.toHaveProperty("passwordHash");
  });
});

it("covers every API route and method, so a new one cannot be forgotten", () => {
  const apiDir = fileURLToPath(new URL(".", import.meta.url));
  const found = readdirSync(apiDir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("route.ts"))
    .flatMap((file) => {
      const route = relative(apiDir, join(apiDir, file, "..")).replaceAll("\\", "/");
      const source = readFileSync(join(apiDir, file), "utf8");
      return [...source.matchAll(/export (?:const|async function) (GET|POST|PUT|PATCH|DELETE)\b/g)].map(
        (match) => `${match[1]} ${route}`,
      );
    })
    // Health and sign-in are deliberately public. The demo reset is called by a scheduler with a
    // secret, not by a user: see lib/demo.test.ts.
    .filter((entry) => !/ (health|demo\/reset|auth\/\[\.\.\.nextauth\])$/.test(entry));

  expect(found.sort()).toEqual(CASES.map((c) => `${c.method} ${c.route}`).sort());
});
