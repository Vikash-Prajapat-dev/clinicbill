/** What the server does for a hospital stay, with the database faked. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn(), findFirst: vi.fn() },
    patient: { findUnique: vi.fn() },
    hospital: { findFirst: vi.fn() },
    service: { findMany: vi.fn() },
    admission: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    admissionCharge: { create: vi.fn(), updateMany: vi.fn() },
    bill: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    payment: { create: vi.fn(), updateMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { addCharge, admitPatient, createInterimBill, dischargeAdmission, removeCharge, takeAdvance } from "./admissions";
import { cancelBill, collectPayment, refundExcess } from "./bills";
import { admitSchema, dischargeSchema } from "./validation/admission";

const request = new Request("http://clinic.local:3003/api/admissions", { method: "POST" });
const clerk = { id: "clerk-1", name: "Clerk", role: "CLERK" as const };
const DAY_MS = 24 * 60 * 60 * 1000;

const room = { id: "room", nameEn: "General ward", nameHi: "वार्ड", category: "Room and nursing", ratePaise: 80000 };
const nursing = { id: "nurse", nameEn: "Nursing", nameHi: "नर्सिंग", category: "Room and nursing", ratePaise: 40000 };

/** Admitted two days ago: two days of room and nursing is 240000 paise. */
const stay = (extra: Record<string, unknown> = {}) => ({
  id: "a1",
  patientId: "p1",
  doctorId: null,
  status: "ADMITTED",
  admittedAt: new Date(Date.now() - 2 * DAY_MS),
  dischargedAt: null,
  roomServiceId: "room",
  wardType: "General ward",
  wardTypeHi: "वार्ड",
  roomRatePaise: 80000,
  nursingServiceId: "nurse",
  nursingName: "Nursing",
  nursingNameHi: "नर्सिंग",
  nursingRatePaise: 40000,
  charges: [],
  bills: [],
  payments: [],
  ...extra,
});

const advance = (amountPaise: number) => ({ id: "adv", billId: null, kind: "ADVANCE", amountPaise });
const discharge = (extra: Record<string, unknown> = {}) => dischargeSchema.parse({ expectedTotalPaise: 240000, ...extra });
const auditActions = () => db.auditLog.create.mock.calls.map(([call]) => call.data.action);
const code = (value: string) => expect.objectContaining({ code: value });

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
  db.$queryRaw.mockResolvedValue([{ value: 7 }]);
  db.patient.findUnique.mockResolvedValue({ id: "p1" });
  db.hospital.findFirst.mockResolvedValue({ settings: { discountLimitPercent: { CLERK: 10, ADMIN: 50 } } });
  db.service.findMany.mockResolvedValue([room, nursing]);
  db.admission.findFirst.mockResolvedValue(null);
  db.admission.findUnique.mockResolvedValue(stay());
  db.admission.create.mockResolvedValue({ id: "a1" });
  db.admissionCharge.create.mockResolvedValue({ id: "c1" });
  db.admissionCharge.updateMany.mockResolvedValue({ count: 1 });
  db.bill.create.mockResolvedValue({ id: "b1", billNo: "CB/2026-27/0007" });
  db.payment.create.mockResolvedValue({ id: "pay-1" });
});

describe("admitting", () => {
  const input = (extra: Record<string, unknown> = {}) =>
    admitSchema.parse({ patientId: "p1", bedLabel: "G-1", roomServiceId: "room", nursingServiceId: "nurse", ...extra });

  it("copies today's daily rates onto the admission", async () => {
    await admitPatient(request, clerk, input());

    expect(db.admission.create.mock.calls[0]![0].data).toMatchObject({
      patientId: "p1",
      bedLabel: "G-1",
      wardType: "General ward",
      roomRatePaise: 80000,
      nursingName: "Nursing",
      nursingRatePaise: 40000,
    });
    expect(auditActions()).toEqual(["ADMISSION_CREATE"]);
  });

  it("refuses a patient who is already admitted", async () => {
    db.admission.findFirst.mockResolvedValueOnce({ id: "a0" });
    await expect(admitPatient(request, clerk, input())).rejects.toEqual(code("ALREADY_ADMITTED"));
    expect(db.admission.create).not.toHaveBeenCalled();
  });

  it("refuses an occupied bed", async () => {
    db.admission.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "a0" });
    await expect(admitPatient(request, clerk, input())).rejects.toEqual(code("BED_OCCUPIED"));
  });

  it("refuses a room charge that is not a room and nursing service", async () => {
    db.service.findMany.mockResolvedValue([{ ...room, category: "Laboratory" }, nursing]);
    await expect(admitPatient(request, clerk, input())).rejects.toEqual(code("SERVICE_UNAVAILABLE"));
  });

  it.each([
    ["in the future", DAY_MS],
    ["more than a month back", -31 * DAY_MS],
  ])("refuses an admission time %s", async (_label, offset) => {
    const admittedAt = new Date(Date.now() + offset).toISOString();
    await expect(admitPatient(request, clerk, input({ admittedAt }))).rejects.toEqual(code("VALIDATION_ERROR"));
  });
});

describe("during the stay", () => {
  it("adds a service at today's rate", async () => {
    db.service.findMany.mockResolvedValue([{ id: "cbc", nameEn: "CBC", nameHi: "सीबीसी", category: "Laboratory", ratePaise: 25000 }]);
    await addCharge(request, clerk, "a1", { serviceId: "cbc", qty: 2 });

    expect(db.admissionCharge.create.mock.calls[0]![0].data).toMatchObject({
      admissionId: "a1",
      name: "CBC",
      ratePaise: 25000,
      qty: 2,
      addedById: "clerk-1",
    });
    expect(auditActions()).toEqual(["CHARGE_ADD"]);
  });

  it("marks a removed charge instead of deleting it", async () => {
    await removeCharge(request, clerk, "a1", "c1");
    expect(db.admissionCharge.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: "c1", admissionId: "a1", removedAt: null },
      data: { removedById: "clerk-1" },
    });
    expect(auditActions()).toEqual(["CHARGE_REMOVE"]);
  });

  it("allows no changes once the final bill is made", async () => {
    db.admission.findUnique.mockResolvedValue(stay({ status: "DISCHARGED", bills: [{ id: "b1" }] }));
    await expect(addCharge(request, clerk, "a1", { serviceId: "room", qty: 1 })).rejects.toEqual(code("BILL_ALREADY_ISSUED"));
    await expect(removeCharge(request, clerk, "a1", "c1")).rejects.toEqual(code("BILL_ALREADY_ISSUED"));
  });

  it("takes an advance against the admission, with no bill", async () => {
    await takeAdvance(request, clerk, "a1", { mode: "CASH", amountPaise: 500000 });

    expect(db.payment.create.mock.calls[0]![0].data).toMatchObject({
      admissionId: "a1",
      kind: "ADVANCE",
      amountPaise: 500000,
      receivedById: "clerk-1",
    });
    expect(db.payment.create.mock.calls[0]![0].data).not.toHaveProperty("billId");
    expect(auditActions()).toEqual(["ADVANCE_CREATE"]);
  });

  it("takes no advance after discharge", async () => {
    db.admission.findUnique.mockResolvedValue(stay({ status: "DISCHARGED" }));
    await expect(takeAdvance(request, clerk, "a1", { mode: "CASH", amountPaise: 100 })).rejects.toEqual(code("NOT_ADMITTED"));
  });

  it("makes an interim bill that takes no money and does not discharge", async () => {
    await createInterimBill(request, clerk, "a1");

    const { data } = db.bill.create.mock.calls[0]![0];
    expect(data).toMatchObject({ kind: "IPD_INTERIM", admissionId: "a1", totalPaise: 240000, discountPaise: 0 });
    expect(data).not.toHaveProperty("payments");
    expect(db.payment.updateMany).not.toHaveBeenCalled();
    expect(db.admission.update).not.toHaveBeenCalled();
  });
});

describe("discharge", () => {
  it("bills the days and charges, then adjusts the advances", async () => {
    db.admission.findUnique.mockResolvedValue(
      stay({
        charges: [{ serviceId: "cbc", name: "CBC", nameHi: null, category: "Laboratory", ratePaise: 25000, qty: 1 }],
        payments: [advance(100000)],
      }),
    );
    await dischargeAdmission(request, clerk, "a1", discharge({ expectedTotalPaise: 265000 }));

    const { data } = db.bill.create.mock.calls[0]![0];
    expect(data).toMatchObject({ kind: "IPD_FINAL", admissionId: "a1", subtotalPaise: 265000, totalPaise: 265000 });
    expect(data.items.create.map((i: { qty: number; amountPaise: number }) => [i.qty, i.amountPaise])).toEqual([
      [2, 160000],
      [2, 80000],
      [1, 25000],
    ]);
    expect(db.payment.updateMany).toHaveBeenCalledWith({
      where: { admissionId: "a1", billId: null },
      data: { billId: "b1" },
    });
    expect(db.admission.update.mock.calls[0]![0].data).toMatchObject({ status: "DISCHARGED" });
    expect(auditActions()).toEqual(["DISCHARGE", "BILL_CREATE"]);
  });

  it("takes the rest at the desk", async () => {
    db.admission.findUnique.mockResolvedValue(stay({ payments: [advance(100000)] }));
    await dischargeAdmission(request, clerk, "a1", discharge({ payment: { mode: "UPI", amountPaise: 140000 } }));

    expect(db.payment.create.mock.calls[0]![0].data).toMatchObject({
      kind: "PAYMENT",
      billId: "b1",
      admissionId: "a1",
      amountPaise: 140000,
    });
  });

  it("refuses more than is due after the advances", async () => {
    db.admission.findUnique.mockResolvedValue(stay({ payments: [advance(100000)] }));
    const over = discharge({ payment: { mode: "CASH", amountPaise: 140001 } });
    await expect(dischargeAdmission(request, clerk, "a1", over)).rejects.toEqual(code("OVERPAYMENT"));
    expect(db.bill.create).not.toHaveBeenCalled();
  });

  it("refuses when the total on screen is out of date", async () => {
    await expect(dischargeAdmission(request, clerk, "a1", discharge({ expectedTotalPaise: 120000 }))).rejects.toEqual(
      code("TOTAL_CHANGED"),
    );
    expect(db.bill.create).not.toHaveBeenCalled();
  });

  it("applies the same discount limits as an OPD bill", async () => {
    const input = discharge({ discount: { type: "percent", basisPoints: 2000 }, expectedTotalPaise: 192000 });
    await expect(dischargeAdmission(request, clerk, "a1", input)).rejects.toEqual(code("OVERRIDE_REQUIRED"));
    expect(db.bill.create).not.toHaveBeenCalled();
  });

  it("issues a final bill again after a cancellation, without adding days", async () => {
    const admittedAt = new Date(Date.now() - 10 * DAY_MS);
    db.admission.findUnique.mockResolvedValue(
      stay({ status: "DISCHARGED", admittedAt, dischargedAt: new Date(admittedAt.getTime() + 2 * DAY_MS) }),
    );
    await dischargeAdmission(request, clerk, "a1", discharge());
    expect(db.bill.create.mock.calls[0]![0].data.totalPaise).toBe(240000);
  });

  it("refuses a second final bill", async () => {
    db.admission.findUnique.mockResolvedValue(stay({ status: "DISCHARGED", bills: [{ id: "b0" }] }));
    await expect(dischargeAdmission(request, clerk, "a1", discharge())).rejects.toEqual(code("BILL_ALREADY_ISSUED"));
  });
});

describe("money on IPD bills", () => {
  const bill = (extra: Record<string, unknown> = {}) => ({
    id: "b1",
    billNo: "CB/2026-27/0007",
    kind: "IPD_FINAL",
    admissionId: "a1",
    status: "ACTIVE",
    createdById: "clerk-1",
    createdAt: new Date(),
    totalPaise: 240000,
    payments: [{ id: "adv", kind: "ADVANCE", mode: "CASH", amountPaise: 300000 }],
    ...extra,
  });

  beforeEach(() => db.bill.findUnique.mockResolvedValue(bill()));

  it("refunds exactly what is above the bill", async () => {
    await refundExcess(request, clerk, "b1", { mode: "CASH" });

    expect(db.payment.create.mock.calls[0]![0].data).toMatchObject({
      kind: "REFUND",
      amountPaise: 60000,
      billId: "b1",
      admissionId: "a1",
    });
    expect(auditActions()).toEqual(["REFUND_CREATE"]);
  });

  it("has nothing to refund on a bill that is not over-paid", async () => {
    db.bill.findUnique.mockResolvedValue(bill({ payments: [] }));
    await expect(refundExcess(request, clerk, "b1", { mode: "CASH" })).rejects.toEqual(code("NOTHING_TO_REFUND"));
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it("keeps the money on the admission when a final bill is cancelled", async () => {
    await expect(cancelBill(request, clerk, "b1", "Wrong rate")).resolves.toEqual({ refundedPaise: 0 });

    expect(db.payment.create).not.toHaveBeenCalled();
    expect(db.payment.updateMany).toHaveBeenCalledWith({ where: { billId: "b1" }, data: { billId: null } });
    expect(auditActions()).toEqual(["BILL_CANCEL"]);
  });

  it("collects no money against an interim bill", async () => {
    db.bill.findUnique.mockResolvedValue(bill({ kind: "IPD_INTERIM", payments: [] }));
    await expect(collectPayment(request, clerk, "b1", { mode: "CASH", amountPaise: 100 })).rejects.toEqual(
      code("INTERIM_NO_PAYMENT"),
    );
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it("records a due collected on a final bill against the admission too", async () => {
    db.bill.findUnique.mockResolvedValue(bill({ payments: [] }));
    await collectPayment(request, clerk, "b1", { mode: "CASH", amountPaise: 100 });
    expect(db.payment.create.mock.calls[0]![0].data).toMatchObject({ billId: "b1", admissionId: "a1" });
  });
});
