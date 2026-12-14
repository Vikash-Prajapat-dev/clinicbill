import { describe, expect, it } from "vitest";
import { MAX_PAISE } from "./money";
import { amountInWords } from "./money-words";

describe("amount in words, English (Indian numbering)", () => {
  it.each([
    [0, "Rupees Zero Only"],
    [100, "Rupees One Only"],
    [1900, "Rupees Nineteen Only"],
    [2000, "Rupees Twenty Only"],
    [2100, "Rupees Twenty One Only"],
    [10000, "Rupees One Hundred Only"],
    [100500, "Rupees One Thousand Five Only"],
    [125050, "Rupees One Thousand Two Hundred Fifty and Fifty Paise Only"],
    [10000000, "Rupees One Lakh Only"],
    [12345600, "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six Only"],
    [1000000000, "Rupees One Crore Only"],
    [MAX_PAISE, "Rupees Two Crore Fourteen Lakh Seventy Four Thousand Eight Hundred Thirty Six and Forty Seven Paise Only"],
    [5, "Rupees Zero and Five Paise Only"],
  ])("%i paise", (paise, expected) => {
    expect(amountInWords(paise, "en")).toBe(expected);
  });

  it.each([-1, 1.5])("rejects %s", (paise) => {
    expect(() => amountInWords(paise, "en")).toThrow(RangeError);
  });
});

describe("amount in words, Hindi", () => {
  it.each([
    [0, "शून्य रुपये मात्र"],
    [100, "एक रुपया मात्र"],
    [7900, "उन्यासी रुपये मात्र"],
    [125050, "एक हज़ार दो सौ पचास रुपये और पचास पैसे मात्र"],
    [12345600, "एक लाख तेईस हज़ार चार सौ छप्पन रुपये मात्र"],
    [1000000000, "एक करोड़ रुपये मात्र"],
  ])("%i paise", (paise, expected) => {
    expect(amountInWords(paise, "hi")).toBe(expected);
  });
});
