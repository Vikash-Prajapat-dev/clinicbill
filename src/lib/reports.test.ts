import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    payment: { findMany: vi.fn() },
    dayClose: { findUnique: vi.fn(), create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { closeDay, dayCloseSchema } from "./day-close";
import { tallyRows, toBillsCsv } from "./export";
import { ageBucket, summariseBilling, summariseMoney } from "./reports";
import { retentionDays } from "./retention";

const at = (ist: string) => new Date(`${ist}+05:30`);
const pay = (kind: "PAYMENT" | "ADVANCE" | "REFUND", mode: "CASH" | "UPI", amountPaise: number, when: string) => ({
  id: "pay-abcdefgh",
  kind,
  mode,
  amountPaise,
  at: at(when),
});

describe("money collected", () => {
  it("adds up each Indian day by mode, taking refunds off", () => {
    const report = summariseMoney([
      pay("PAYMENT", "CASH", 50000, "2026-12-10T23:50:00"),
      pay("ADVANCE", "UPI", 100000, "2026-12-11T00:10:00"),
      pay("REFUND", "CASH", 20000, "2026-12-11T09:00:00"),
    ]);

    expect(report.days).toEqual([
      { date: "2026-12-10", CASH: 50000, UPI: 0, CARD: 0, INSURANCE: 0, total: 50000 },
      { date: "2026-12-11", CASH: -20000, UPI: 100000, CARD: 0, INSURANCE: 0, total: 80000 },
    ]);
    expect(report.totals).toEqual({ CASH: 30000, UPI: 100000, CARD: 0, INSURANCE: 0, total: 130000 });
    expect([report.receivedPaise, report.refundedPaise]).toEqual([150000, 20000]);
  });
});

describe("billing", () => {
  const bill = (doctor: string | null, discountPaise: number, items: [string, number][]) => {
    const subtotalPaise = items.reduce((sum, [, amount]) => sum + amount, 0);
    return {
      discountPaise,
      totalPaise: subtotalPaise - discountPaise,
      doctor: doctor ? { name: doctor } : null,
      items: items.map(([category, amountPaise]) => ({ category, amountPaise })),
    };
  };

  it("reconciles categories less discount to the amount billed, and to the doctors", () => {
    const report = summariseBilling([
      bill("Dr A", 5000, [["Laboratory", 30000], ["Consultation", 20000]]),
      bill(null, 0, [["Laboratory", 10000]]),
    ]);

    expect(report.categories).toEqual([
      { category: "Consultation", paise: 20000 },
      { category: "Laboratory", paise: 40000 },
    ]);
    expect([report.billCount, report.discountPaise, report.billedPaise]).toEqual([2, 5000, 55000]);
    expect(report.doctors).toEqual([
      { name: "Dr A", bills: 1, paise: 45000 },
      { name: null, bills: 1, paise: 10000 },
    ]);
  });
});

it.each([
  ["2026-12-14T01:00:00", "0-7"],
  ["2026-12-07T23:00:00", "0-7"],
  ["2026-12-06T23:00:00", "8-30"],
  ["2026-11-13T10:00:00", "31-90"],
  ["2026-09-01T10:00:00", "90+"],
])("ages a due from %s as %s days", (billed, bucket) => {
  expect(ageBucket(at(billed), at("2026-12-14T12:00:00"))).toBe(bucket);
});

describe("closing a day", () => {
  const request = new Request("http://clinic.local:3003/api/day-close", { method: "POST" });
  const user = { id: "acc-1", name: "Accounts", role: "ACCOUNTS" as const };
  const close = (extra: Record<string, unknown> = {}) =>
    closeDay(
      request,
      user,
      dayCloseSchema.parse({ date: "2026-12-10", expectedCashPaise: 30000, countedCashPaise: 30000, ...extra }),
    );
  const code = (value: string) => expect.objectContaining({ code: value });

  beforeEach(() => {
    vi.clearAllMocks();
    db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
    db.payment.findMany.mockResolvedValue([{ kind: "PAYMENT", amountPaise: 50000 }, { kind: "REFUND", amountPaise: 20000 }]);
    db.dayClose.findUnique.mockResolvedValue(null);
    db.dayClose.create.mockResolvedValue({ id: "d1" });
  });

  it("records the server's expected cash beside the counted cash", async () => {
    await close();
    expect(db.dayClose.create.mock.calls[0]![0].data).toMatchObject({
      expectedCashPaise: 30000,
      countedCashPaise: 30000,
      closedById: "acc-1",
    });
    expect(db.payment.findMany.mock.calls[0]![0].where).toMatchObject({ mode: "CASH" });
    expect(db.auditLog.create).toHaveBeenCalled();
  });

  it("needs a note when the cash does not match", async () => {
    await expect(close({ countedCashPaise: 29000 })).rejects.toEqual(code("NOTE_REQUIRED"));
    await expect(close({ countedCashPaise: 29000, note: "Ten rupee coins short" })).resolves.toBeDefined();
  });

  it("refuses a second close, a stale total and a future day", async () => {
    db.dayClose.findUnique.mockResolvedValueOnce({ id: "d0" });
    await expect(close()).rejects.toEqual(code("ALREADY_CLOSED"));
    await expect(close({ expectedCashPaise: 1 })).rejects.toEqual(code("EXPECTED_CHANGED"));
    await expect(close({ date: "2999-01-01" })).rejects.toEqual(code("VALIDATION_ERROR"));
    expect(db.dayClose.create).not.toHaveBeenCalled();
  });
});

describe("exports", () => {
  const bill = {
    billNo: "CB/2026-27/0001",
    createdAt: at("2026-12-10T10:00:00"),
    cancelledAt: null,
    discountPaise: 5000,
    totalPaise: 45000,
    items: [
      { category: "Laboratory", amountPaise: 30000 },
      { category: "Consultation", amountPaise: 20000 },
    ],
  };
  const balance = (rows: ReturnType<typeof tallyRows>) => {
    const sums = new Map<string, number>();
    for (const row of rows) {
      const key = `${row.type} ${row.number}`;
      sums.set(key, (sums.get(key) ?? 0) + (row.side === "Dr" ? row.paise : -row.paise));
    }
    return [...sums.values()];
  };

  it("writes vouchers that each balance", () => {
    const rows = tallyRows({
      bills: [bill],
      cancelled: [{ ...bill, billNo: "CB/2026-27/0002", cancelledAt: at("2026-12-11T10:00:00") }],
      payments: [pay("PAYMENT", "CASH", 45000, "2026-12-10T10:00:00"), pay("REFUND", "UPI", 1000, "2026-12-11T10:00:00")],
    });

    expect([...new Set(rows.map((r) => r.type))]).toEqual(["Sales", "Credit Note", "Receipt", "Payment"]);
    expect(balance(rows).every((sum) => sum === 0)).toBe(true);
    expect(rows.find((r) => r.type === "Credit Note")!.date).toBe("11-12-2026");
  });

  it("writes a bill list a spreadsheet will not run as formulas", () => {
    const csv = toBillsCsv([
      {
        billNo: "CB/2026-27/0001",
        date: "2026-12-10",
        kind: "OPD",
        status: "CANCELLED",
        patient: "=HYPERLINK(1)",
        uhid: "UH000001",
        doctor: "",
        subtotalPaise: 50000,
        discountPaise: 0,
        totalPaise: 50000,
        paidPaise: 0,
        balancePaise: -100,
        cancelReason: "Wrong patient",
        billedBy: "Clerk",
      },
    ]);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("500.00");
    expect(csv).toContain(",-1.00,");
  });
});

it.each([
  [undefined, 90],
  ["", 90],
  ["180", 180],
  ["0", null],
  ["5", null],
  ["ninety", null],
])("reads RETENTION_DAYS %s as %s", (value, days) => {
  expect(retentionDays(value)).toBe(days);
});
