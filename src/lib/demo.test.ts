/** Demo mode: the nightly reset wipes a database, so most of this is about when it must refuse. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, seedDemo } = vi.hoisted(() => ({
  db: {
    hospital: { findMany: vi.fn() },
    user: { count: vi.fn(), findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
    $queryRaw: vi.fn(),
    $executeRawUnsafe: vi.fn(),
    $transaction: vi.fn(),
  },
  seedDemo: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/auth", () => ({ handlers: { GET: vi.fn(), POST: async () => new Response("signed in") } }));
vi.mock("@/lib/demo-seed", () => ({ seedDemo }));
vi.mock("@/lib/auth/password", () => ({
  hashPassword: async () => "hash",
  verifyPassword: async () => false,
}));

import { NextRequest } from "next/server";
import { POST as signIn } from "@/app/api/auth/[...nextauth]/route";
import { GET } from "@/app/api/demo/reset/route";
import { writeAudit } from "@/lib/audit";
import { authenticate } from "@/lib/auth/login";
import { loginLimiter } from "@/lib/auth/rate-limit";

const SECRET = "a-cron-secret-of-some-length";
const call = (authorization?: string) =>
  GET(new Request("http://demo.local/api/demo/reset", { headers: authorization ? { authorization } : {} }));
const demo = () => {
  vi.stubEnv("DEMO_MODE", "true");
  vi.stubEnv("CRON_SECRET", SECRET);
};
const expectUntouched = () => {
  expect(db.$executeRawUnsafe).not.toHaveBeenCalled();
  expect(seedDemo).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
  db.hospital.findMany.mockResolvedValue([{ name: "Sanjeevani Demo Hospital" }]);
  db.user.count.mockResolvedValue(4);
  db.$queryRaw.mockResolvedValue([{ tablename: "bills" }, { tablename: "users" }]);
  seedDemo.mockResolvedValue({ services: 40, patients: 30, bills: 60 });
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/demo/reset", () => {
  it("does not exist outside demo mode, even with the secret", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(404);
    expectUntouched();
  });

  it.each([
    ["no header", undefined],
    ["a wrong secret", "Bearer nope"],
    ["the secret without Bearer", SECRET],
  ])("refuses %s", async (_label, header) => {
    demo();
    expect((await call(header)).status).toBe(401);
    expectUntouched();
  });

  it.each([
    ["no secret is set", ""],
    ["the secret is too short", "short"],
  ])("refuses everyone when %s", async (_label, secret) => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("CRON_SECRET", secret);
    expect((await call(`Bearer ${secret}`)).status).toBe(401);
    expectUntouched();
  });

  it.each([
    ["a real hospital", [{ name: "City Hospital" }], 3],
    ["users but no hospital yet", [], 1],
  ])("never wipes a database holding %s", async (_label, hospitals, users) => {
    demo();
    db.hospital.findMany.mockResolvedValue(hospitals);
    db.user.count.mockResolvedValue(users);
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "NOT_DEMO_DATA" } });
    expectUntouched();
  });

  it.each([
    ["the demo data", [{ name: "Sanjeevani Demo Hospital" }], 4],
    ["nothing", [], 0],
  ])("empties and reseeds a database holding %s", async (_label, hospitals, users) => {
    demo();
    db.hospital.findMany.mockResolvedValue(hospitals);
    db.user.count.mockResolvedValue(users);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(200);
    expect(db.$executeRawUnsafe).toHaveBeenCalledWith('TRUNCATE "bills", "users" RESTART IDENTITY CASCADE');
    expect(seedDemo).toHaveBeenCalledWith(db, "hash");
  });
});

describe("visitors to a public demo", () => {
  const from = new Request("http://demo.local", { headers: { "x-forwarded-for": "203.0.113.7" } });
  const entry = { actorUserId: "u1", action: "X", entity: "Y", entityId: "1" };

  it("leave no IP address in the audit log", async () => {
    demo();
    await writeAudit(db as never, from, entry);
    expect(db.auditLog.create).toHaveBeenCalledWith({ data: { ...entry, ip: null } });
  });

  it("keep the IP address on a real install", async () => {
    await writeAudit(db as never, from, entry);
    expect(db.auditLog.create).toHaveBeenCalledWith({ data: { ...entry, ip: "203.0.113.7" } });
  });

  it("cannot lock the shared logins for each other", async () => {
    demo();
    db.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 8; i++) await authenticate({ phone: "9000000001", password: "wrong-password" });
    expect((await authenticate({ phone: "9000000001", password: "wrong-password" })).status).toBe("invalid");
    loginLimiter.reset("9000000001");
  });

  it.each([
    ["the demo lets a sign-in through", "true", 200],
    ["a real install still answers 429", "false", 429],
  ])("after many wrong passwords, %s at the sign-in route", async (_label, mode, status) => {
    vi.stubEnv("DEMO_MODE", mode);
    for (let i = 0; i < 8; i++) loginLimiter.recordFailure("9000000001");
    const request = new NextRequest("http://demo.local/api/auth/callback/credentials", {
      method: "POST",
      body: new URLSearchParams({ phone: "9000000001" }),
    });
    expect((await signIn(request)).status).toBe(status);
    loginLimiter.reset("9000000001");
  });
});
