import { describe, expect, it } from "vitest";
import { computeBill, MAX_QTY } from "./billing";
import { settle, stayDays, stayLines, type StayTerms } from "./ipd";

const at = (ist: string) => new Date(`${ist}+05:30`);

const terms: StayTerms = {
  roomServiceId: "room",
  wardType: "General ward bed per day",
  wardTypeHi: "सामान्य वार्ड बिस्तर प्रतिदिन",
  roomRatePaise: 80000,
  nursingServiceId: "nurse",
  nursingName: "Nursing charge per day",
  nursingNameHi: "नर्सिंग शुल्क प्रतिदिन",
  nursingRatePaise: 40000,
};

const charge = (extra: Partial<Parameters<typeof stayLines>[1][number]> = {}) => ({
  serviceId: "cbc",
  name: "CBC",
  nameHi: "सीबीसी",
  category: "Laboratory",
  ratePaise: 25000,
  qty: 1,
  ...extra,
});

describe("days charged", () => {
  it.each([
    ["admitted and discharged the same day", "2026-12-10T09:00:00", "2026-12-10T18:00:00", 1],
    ["one night, discharged next morning", "2026-12-10T09:00:00", "2026-12-11T08:00:00", 1],
    ["a few minutes either side of midnight", "2026-12-10T23:55:00", "2026-12-11T00:05:00", 1],
    ["two nights", "2026-12-10T09:00:00", "2026-12-12T20:00:00", 2],
    ["across the new year", "2026-12-30T10:00:00", "2027-01-02T10:00:00", 3],
    ["across the financial year", "2027-03-31T10:00:00", "2027-04-02T10:00:00", 2],
  ])("%s", (_label, from, to, days) => {
    expect(stayDays(at(from), at(to))).toBe(days);
  });

  it("uses the Indian date, not the UTC one", () => {
    // 04:00 and 06:00 IST on the 11th are on different days in UTC.
    expect(stayDays(at("2026-12-11T04:00:00"), at("2026-12-11T06:00:00"))).toBe(1);
    expect(stayDays(at("2026-12-10T20:00:00"), at("2026-12-12T04:00:00"))).toBe(2);
  });
});

describe("running bill lines", () => {
  it("charges room and nursing for every day, then the other services", () => {
    const lines = stayLines(terms, [charge()], 3);

    expect(lines.map((l) => [l.name, l.qty, l.ratePaise, l.category])).toEqual([
      ["General ward bed per day", 3, 80000, "Room and nursing"],
      ["Nursing charge per day", 3, 40000, "Room and nursing"],
      ["CBC", 1, 25000, "Laboratory"],
    ]);
    expect(computeBill(lines).totalPaise).toBe(385000);
  });

  it("leaves out nursing when none was chosen", () => {
    const lines = stayLines(
      { ...terms, nursingServiceId: null, nursingName: null, nursingNameHi: null, nursingRatePaise: null },
      [],
      2,
    );
    expect(lines).toHaveLength(1);
    expect(computeBill(lines).totalPaise).toBe(160000);
  });

  it("adds up the same service at the same rate, keeping different rates apart", () => {
    const lines = stayLines(terms, [charge(), charge({ qty: 2 }), charge({ ratePaise: 30000 })], 1);
    expect(lines.slice(2).map((l) => [l.qty, l.ratePaise])).toEqual([
      [3, 25000],
      [1, 30000],
    ]);
  });

  it("starts another line rather than pass the largest quantity", () => {
    const lines = stayLines(terms, [charge({ qty: MAX_QTY }), charge({ qty: 2 })], 1);
    expect(lines.slice(2).map((l) => l.qty)).toEqual([MAX_QTY, 2]);
  });
});

describe("advance adjustment and refund", () => {
  const advance = (amountPaise: number) => ({ kind: "ADVANCE" as const, amountPaise });
  const refund = (amountPaise: number) => ({ kind: "REFUND" as const, amountPaise });

  it.each([
    ["advances short of the bill leave a due", 500000, [advance(200000), advance(100000)], 300000, 200000, 0],
    ["advances equal to the bill settle it", 300000, [advance(300000)], 300000, 0, 0],
    ["advances above the bill are refundable", 300000, [advance(500000)], 500000, 0, 200000],
    ["a refund already given is not owed again", 300000, [advance(500000), refund(200000)], 300000, 0, 0],
    ["a re-issued higher bill asks for the difference", 350000, [advance(500000), refund(200000)], 300000, 50000, 0],
    ["a fully discounted bill returns everything", 0, [advance(100000)], 100000, 0, 100000],
  ])("%s", (_label, total, payments, paidPaise, duePaise, refundPaise) => {
    expect(settle(total, payments)).toEqual({ paidPaise, duePaise, refundPaise });
  });
});
