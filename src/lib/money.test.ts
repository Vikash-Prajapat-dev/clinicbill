import { describe, expect, it } from "vitest";
import { assertPaise, formatPaise, MAX_PAISE, paiseToRupeeString, rupeesToPaise } from "./money";

describe("formatPaise", () => {
  it.each([
    [0, "₹0.00"],
    [5, "₹0.05"],
    [15000, "₹150.00"],
    [12345650, "₹1,23,456.50"],
    [1000000000, "₹1,00,00,000.00"],
    [-2550, "-₹25.50"],
  ])("formats %i paise as %s", (paise, expected) => {
    expect(formatPaise(paise)).toBe(expected);
  });
});

describe("assertPaise", () => {
  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, MAX_PAISE + 1])("rejects %s", (value) => {
    expect(() => assertPaise(value)).toThrow(RangeError);
  });
});

describe("rupeesToPaise", () => {
  it.each([
    ["150", 15000],
    ["150.5", 15050],
    ["0.05", 5],
    ["1,23,456.78", 12345678],
    ["19.99", 1999],
  ])("reads %s as %i paise", (input, expected) => {
    expect(rupeesToPaise(input)).toBe(expected);
  });

  it.each(["", "-1", "1.234", "ten", "1e5", "999999999"])("rejects %j", (input) => {
    expect(rupeesToPaise(input)).toBeNull();
  });

  it("writes paise back as rupees", () => {
    expect(paiseToRupeeString(12345605)).toBe("123456.05");
  });
});

describe("formatPaise on report totals", () => {
  it("shows a sum larger than one database amount can hold", () => {
    expect(formatPaise(5_000_000_000)).toBe("₹5,00,00,000.00");
  });

  it("still rejects fractions of a paisa", () => {
    expect(() => formatPaise(1.5)).toThrow(RangeError);
  });
});
