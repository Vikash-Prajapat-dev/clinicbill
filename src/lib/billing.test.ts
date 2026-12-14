import { describe, expect, it } from "vitest";
import { financialYear, formatBillNo } from "./billing";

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
