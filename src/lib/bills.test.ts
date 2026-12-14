/** The money rules the server applies when writing bills, with the database faked. */
import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn(), findFirst: vi.fn() },
    patient: { findUnique: vi.fn() },
    hospital: { findFirst: vi.fn() },
    service: { findMany: vi.fn() },
    bill: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    payment: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { cancelBill, collectPayment, createBill } from "./bills";
import { createBillSchema } from "./validation/bill";

const request = new Request("http://clinic.local:3003/api/bills", { method: "POST" });
const clerk = { id: "clerk-1", name: "Clerk", role: "CLERK" as const };
const admin = { id: "admin-1", name: "Admin", role: "ADMIN" as const };
const adminRecord = { id: "admin-1", role: "ADMIN", active: true, passwordHash: bcrypt.hashSync("Admin-pass-1", 4) };

const input = (extra: Record<string, unknown> = {}) =>
  createBillSchema.parse({
    patientId: "p1",
    items: [{ serviceId: "s1", qty: 2 }],
    expectedTotalPaise: 100000,
    ...extra,
  });

const storedBill = (extra: Record<string, unknown> = {}) => ({
  id: "b1",
  billNo: "CB/2026-27/0001",
  status: "ACTIVE",
  createdById: "clerk-1",
  createdAt: new Date(),
  totalPaise: 100000,
  payments: [],
  ...extra,
});

const auditActions = () => db.auditLog.create.mock.calls.map(([call]) => call.data.action);

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
  db.$queryRaw.mockResolvedValue([{ value: 7 }]);
  db.patient.findUnique.mockResolvedValue({ id: "p1" });
  db.hospital.findFirst.mockResolvedValue({ settings: { discountLimitPercent: { CLERK: 10, ADMIN: 50 } } });
  db.service.findMany.mockResolvedValue([
    { id: "s1", nameEn: "ECG", nameHi: "ईसीजी", category: "Radiology", ratePaise: 50000 },
  ]);
  db.user.findUnique.mockResolvedValue(adminRecord);
  db.bill.create.mockResolvedValue({ id: "b1", billNo: "CB/2026-27/0007" });
  db.bill.findUnique.mockResolvedValue(storedBill());
});

describe("creating a bill", () => {
  it("takes prices from the rate list and records the payment", async () => {
    await createBill(request, clerk, input({ payments: [{ mode: "CASH", amountPaise: 40000 }] }));

    const { data } = db.bill.create.mock.calls[0]![0];
    expect(data).toMatchObject({ subtotalPaise: 100000, discountPaise: 0, totalPaise: 100000, createdById: "clerk-1" });
    expect(data.items.create).toEqual([
      expect.objectContaining({ name: "ECG", nameHi: "ईसीजी", ratePaise: 50000, qty: 2, amountPaise: 100000 }),
    ]);
    expect(data.payments.create).toEqual([
      expect.objectContaining({ kind: "PAYMENT", mode: "CASH", amountPaise: 40000 }),
    ]);
    expect(auditActions()).toEqual(["BILL_CREATE"]);
  });

  it.each([
    ["the total the clerk saw is out of date", { expectedTotalPaise: 90000 }, "TOTAL_CHANGED"],
    ["payment is above the total", { payments: [{ mode: "CASH", amountPaise: 100001 }] }, "OVERPAYMENT"],
    [
      "the discount is above the admin limit",
      { discount: { type: "percent", basisPoints: 5001 }, expectedTotalPaise: 49990 },
      "DISCOUNT_TOO_HIGH",
    ],
  ])("is refused when %s", async (_label, extra, code) => {
    await expect(createBill(request, clerk, input(extra))).rejects.toMatchObject({ code });
    expect(db.bill.create).not.toHaveBeenCalled();
  });

  it("is refused when a service has left the rate list", async () => {
    db.service.findMany.mockResolvedValue([]);
    await expect(createBill(request, clerk, input())).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

describe("a discount above the clerk's limit", () => {
  const discounted = (override?: { phone: string; password: string }) =>
    input({ discount: { type: "amount", paise: 20000 }, expectedTotalPaise: 80000, override });

  it("needs an admin's approval", async () => {
    await expect(createBill(request, clerk, discounted())).rejects.toMatchObject({ code: "OVERRIDE_REQUIRED" });
    expect(db.bill.create).not.toHaveBeenCalled();
  });

  it("is saved with approval, and the audit log names the admin", async () => {
    await createBill(request, clerk, discounted({ phone: "9000000001", password: "Admin-pass-1" }));

    expect(auditActions()).toEqual(["BILL_CREATE", "DISCOUNT_OVERRIDE"]);
    expect(db.auditLog.create.mock.calls[1]![0].data.actorUserId).toBe("admin-1");
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain("Admin-pass-1");
  });

  it.each([
    ["a wrong password", adminRecord, "nope"],
    ["a deactivated admin", { ...adminRecord, active: false }, "Admin-pass-1"],
    ["someone who is not an admin", { ...adminRecord, role: "CLERK" }, "Admin-pass-1"],
  ])("rejects %s", async (label, record, password) => {
    db.user.findUnique.mockResolvedValue(record);
    await expect(
      createBill(request, { ...clerk, id: `clerk-${label}` }, discounted({ phone: "9000000001", password })),
    ).rejects.toMatchObject({ code: "OVERRIDE_REFUSED" });
    expect(db.bill.create).not.toHaveBeenCalled();
  });

  it("stops after five wrong guesses", async () => {
    const guesser = { ...clerk, id: "guesser" };
    const wrong = discounted({ phone: "9000000001", password: "nope" });
    for (let i = 0; i < 5; i += 1) {
      await expect(createBill(request, guesser, wrong)).rejects.toMatchObject({ code: "OVERRIDE_REFUSED" });
    }
    await expect(createBill(request, guesser, wrong)).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("cancelling a bill", () => {
  it("keeps the bill, stores the reason and returns the money the way it came", async () => {
    db.bill.findUnique.mockResolvedValue(
      storedBill({
        payments: [
          { kind: "PAYMENT", mode: "CASH", amountPaise: 30000 },
          { kind: "PAYMENT", mode: "UPI", amountPaise: 50000 },
          { kind: "PAYMENT", mode: "CASH", amountPaise: 10000 },
        ],
      }),
    );

    await expect(cancelBill(request, clerk, "b1", "Wrong patient")).resolves.toEqual({ refundedPaise: 90000 });
    expect(db.payment.create.mock.calls.map(([call]) => call.data)).toEqual([
      expect.objectContaining({ kind: "REFUND", mode: "CASH", amountPaise: 40000 }),
      expect.objectContaining({ kind: "REFUND", mode: "UPI", amountPaise: 50000 }),
    ]);
    expect(db.bill.update).toHaveBeenCalledWith({
      where: { id: "b1" },
      data: { status: "CANCELLED", cancelReason: "Wrong patient", cancelledAt: expect.any(Date) },
    });
    expect(auditActions()).toEqual(["BILL_CANCEL"]);
  });

  it("stops a clerk cancelling a colleague's bill, but not an admin", async () => {
    db.bill.findUnique.mockResolvedValue(storedBill({ createdById: "clerk-2" }));
    await expect(cancelBill(request, clerk, "b1", "Wrong")).rejects.toMatchObject({ status: 403 });
    expect(db.bill.update).not.toHaveBeenCalled();
    await expect(cancelBill(request, admin, "b1", "Wrong")).resolves.toEqual({ refundedPaise: 0 });
  });

  it("cannot be done twice", async () => {
    db.bill.findUnique.mockResolvedValue(storedBill({ status: "CANCELLED" }));
    await expect(cancelBill(request, admin, "b1", "Again")).rejects.toMatchObject({ code: "ALREADY_CANCELLED" });
    expect(db.payment.create).not.toHaveBeenCalled();
  });
});

describe("collecting a due", () => {
  const partPaid = storedBill({ payments: [{ kind: "PAYMENT", mode: "CASH", amountPaise: 60000 }] });

  it("accepts up to the balance", async () => {
    db.bill.findUnique.mockResolvedValue(partPaid);
    await expect(collectPayment(request, clerk, "b1", { mode: "UPI", amountPaise: 40000 })).resolves.toEqual({
      balancePaise: 0,
    });
    expect(auditActions()).toEqual(["PAYMENT_CREATE"]);
  });

  it("refuses more than the balance", async () => {
    db.bill.findUnique.mockResolvedValue(partPaid);
    await expect(collectPayment(request, clerk, "b1", { mode: "UPI", amountPaise: 40001 })).rejects.toMatchObject({
      code: "OVERPAYMENT",
    });
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it("refuses a cancelled bill", async () => {
    db.bill.findUnique.mockResolvedValue(storedBill({ status: "CANCELLED" }));
    await expect(collectPayment(request, clerk, "b1", { mode: "CASH", amountPaise: 1 })).rejects.toMatchObject({
      code: "ALREADY_CANCELLED",
    });
  });
});
