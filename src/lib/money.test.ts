import { describe, expect, it } from "vitest";
import { assertPaise, formatPaise, MAX_PAISE } from "./money";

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
