import { describe, expect, it } from "vitest";
import {
  balancePaise,
  canCancelBill,
  checkDiscount,
  computeBill,
  financialYear,
  formatBillNo,
  istDate,
  istDayRange,
  netPaidPaise,
  percentOfPaise,
} from "./billing";
import { MAX_PAISE } from "./money";

describe("financialYear", () => {
  it("stays in the old year until midnight IST on 31 March", () => {
    expect(financialYear(new Date("2027-03-31T23:59:59+05:30"))).toBe("2026-27");
  });

  it("starts the new year at midnight IST on 1 April", () => {
    expect(financialYear(new Date("2027-04-01T00:00:00+05:30"))).toBe("2027-28");
  });

  it("pads the short year across a century", () => {
    expect(financialYear(new Date("2099-06-01T12:00:00+05:30"))).toBe("2099-00");
  });
});

describe("formatBillNo", () => {
  it("pads to four digits", () => {
    expect(formatBillNo("2026-27", 1)).toBe("CB/2026-27/0001");
  });

  it("keeps growing past 9999", () => {
    expect(formatBillNo("2026-27", 12345)).toBe("CB/2026-27/12345");
  });

  it.each([0, -1, 1.5])("rejects sequence %s", (sequence) => {
    expect(() => formatBillNo("2026-27", sequence)).toThrow(RangeError);
  });
});

describe("rounding to paise", () => {
  it.each([
    [10000, 1000, 1000], // 10% of ₹100
    [999, 1000, 100], // 99.9 paise rounds up
    [994, 1000, 99], // 99.4 paise rounds down
    [5, 1000, 1], // exactly half rounds up
    [33333, 3333, 11110], // 33.33% of ₹333.33
    [MAX_PAISE, 10000, MAX_PAISE], // no float drift at the top of the range
    [12345, 0, 0],
  ])("%i paise at %i basis points is %i paise", (paise, basisPoints, expected) => {
    expect(percentOfPaise(paise, basisPoints)).toBe(expected);
  });

  it.each([-1, 10001, 12.5])("rejects %s basis points", (basisPoints) => {
    expect(() => percentOfPaise(100, basisPoints)).toThrow(RangeError);
  });
});

describe("bill totals", () => {
  const lines = [
    { ratePaise: 30000, qty: 1 },
    { ratePaise: 8050, qty: 3 },
  ];

  it("adds rate times quantity", () => {
    expect(computeBill(lines)).toEqual({
      amounts: [30000, 24150],
      subtotalPaise: 54150,
      discountPaise: 0,
      totalPaise: 54150,
    });
  });

  it("takes off a rupee discount", () => {
    expect(computeBill(lines, { type: "amount", paise: 4150 })).toMatchObject({
      discountPaise: 4150,
      totalPaise: 50000,
    });
  });

  it("takes off a percent discount, rounded to paise", () => {
    expect(computeBill(lines, { type: "percent", basisPoints: 750 })).toMatchObject({
      discountPaise: 4061, // 4061.25
      totalPaise: 50089,
    });
  });

  it("allows a free bill", () => {
    expect(computeBill(lines, { type: "percent", basisPoints: 10000 }).totalPaise).toBe(0);
  });

  it.each([
    ["no lines", [], undefined],
    ["a zero quantity", [{ ratePaise: 100, qty: 0 }], undefined],
    ["a fractional quantity", [{ ratePaise: 100, qty: 1.5 }], undefined],
    ["a negative rate", [{ ratePaise: -100, qty: 1 }], undefined],
    ["a total too large to store", [{ ratePaise: MAX_PAISE, qty: 2 }], undefined],
    ["a discount above the subtotal", [{ ratePaise: 100, qty: 1 }], { type: "amount", paise: 101 } as const],
    ["a negative discount", [{ ratePaise: 100, qty: 1 }], { type: "amount", paise: -1 } as const],
  ])("rejects %s", (_label, badLines, discount) => {
    expect(() => computeBill(badLines, discount)).toThrow(RangeError);
  });
});

describe("discount rules", () => {
  const limits = { CLERK: 10, ADMIN: 50 };

  it.each([
    ["CLERK", 0, "OK"],
    ["CLERK", 10000, "OK"], // exactly 10%
    ["CLERK", 10001, "NEEDS_OVERRIDE"],
    ["CLERK", 50000, "NEEDS_OVERRIDE"],
    ["CLERK", 50001, "TOO_HIGH"],
    ["ADMIN", 50000, "OK"],
    ["ADMIN", 50001, "TOO_HIGH"],
  ] as const)("%s giving %i paise off ₹1000 is %s", (role, discount, expected) => {
    expect(checkDiscount(role, 100000, discount, limits)).toBe(expected);
  });

  it("rounds the limit the same way as a percent discount, so exactly the limit is allowed", () => {
    const { subtotalPaise, discountPaise } = computeBill([{ ratePaise: 999, qty: 1 }], {
      type: "percent",
      basisPoints: 1000,
    });
    expect(checkDiscount("CLERK", subtotalPaise, discountPaise, limits)).toBe("OK");
  });

  it("lets a clerk give nothing when the limit is zero", () => {
    expect(checkDiscount("CLERK", 100000, 1, { CLERK: 0, ADMIN: 100 })).toBe("NEEDS_OVERRIDE");
  });
});

describe("balance", () => {
  const payment = (kind: "PAYMENT" | "ADVANCE" | "REFUND", amountPaise: number) => ({ kind, amountPaise });

  it("is the total less money received, plus money returned", () => {
    const payments = [payment("PAYMENT", 3000), payment("ADVANCE", 2000), payment("REFUND", 1000)];
    expect(netPaidPaise(payments)).toBe(4000);
    expect(balancePaise(10000, payments)).toBe(6000);
  });

  it("is the whole total for a credit bill", () => {
    expect(balancePaise(10000, [])).toBe(10000);
  });
});

describe("IST calendar days", () => {
  it("puts 18:30 UTC on the next day", () => {
    expect(istDate(new Date("2026-12-13T18:30:00Z"))).toBe("2026-12-14");
    expect(istDate(new Date("2026-12-13T18:29:59Z"))).toBe("2026-12-13");
  });

  it("covers one day from midnight to midnight IST", () => {
    expect(istDayRange("2026-12-14")).toEqual({
      start: new Date("2026-12-13T18:30:00Z"),
      end: new Date("2026-12-14T18:30:00Z"),
    });
  });

  it.each(["", "14-12-2026", "2026-13-01", "2026-02-30"])("rejects %j", (value) => {
    expect(istDayRange(value)).toBeNull();
  });
});

describe("who may cancel a bill", () => {
  const now = new Date("2026-12-14T15:00:00+05:30");
  const bill = { status: "ACTIVE" as const, createdById: "clerk", createdAt: new Date("2026-12-14T09:00:00+05:30") };
  const clerk = { id: "clerk", role: "CLERK" as const };

  it("lets a clerk cancel their own bill the same day", () => {
    expect(canCancelBill(clerk, bill, now)).toBe(true);
  });

  it("stops a clerk after midnight IST", () => {
    expect(canCancelBill(clerk, bill, new Date("2026-12-15T00:00:00+05:30"))).toBe(false);
  });

  it("stops a clerk cancelling someone else's bill", () => {
    expect(canCancelBill({ id: "other", role: "CLERK" }, bill, now)).toBe(false);
  });

  it("lets an admin cancel any bill, any day", () => {
    expect(canCancelBill({ id: "admin", role: "ADMIN" }, bill, new Date("2027-02-01T00:00:00Z"))).toBe(true);
  });

  it.each(["ACCOUNTS", "DOCTOR"] as const)("never lets %s cancel", (role) => {
    expect(canCancelBill({ id: "clerk", role }, bill, now)).toBe(false);
  });

  it("cannot cancel twice", () => {
    expect(canCancelBill({ id: "admin", role: "ADMIN" }, { ...bill, status: "CANCELLED" }, now)).toBe(false);
  });
});
