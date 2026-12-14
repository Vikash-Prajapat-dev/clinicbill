/** All money in ClinicBill is an integer number of paise. Never a float of rupees. */

/** Largest value a PostgreSQL `integer` column holds (about Rs 2.14 crore). */
export const MAX_PAISE = 2_147_483_647;

export function assertPaise(value: number): number {
  if (!Number.isInteger(value) || Math.abs(value) > MAX_PAISE) {
    throw new RangeError(`Not a valid paise amount: ${value}`);
  }
  return value;
}

const indianGrouping = new Intl.NumberFormat("en-IN");

/** 12345650 -> "₹1,23,456.50" */
export function formatPaise(paise: number): string {
  // Report totals add up many amounts, so the one-column limit does not apply to display.
  if (!Number.isSafeInteger(paise)) throw new RangeError(`Not a valid paise amount: ${paise}`);
  const absolute = Math.abs(paise);
  const remainder = absolute % 100;
  const rupees = (absolute - remainder) / 100;
  const sign = paise < 0 ? "-" : "";
  return `${sign}₹${indianGrouping.format(rupees)}.${String(remainder).padStart(2, "0")}`;
}

const RUPEE_PATTERN = /^(\d{1,9})(?:\.(\d{1,2}))?$/;

/**
 * "1,500.5" -> 150050. Works on the digits, never through a float.
 * Returns null for anything that is not a plain non-negative rupee amount.
 */
export function rupeesToPaise(input: string): number | null {
  const match = RUPEE_PATTERN.exec(input.trim().replaceAll(",", ""));
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return paise <= MAX_PAISE ? paise : null;
}

/** 150050 -> "1500.50", for form fields and CSV. */
export function paiseToRupeeString(paise: number): string {
  const absolute = Math.abs(assertPaise(paise));
  const remainder = absolute % 100;
  return `${paise < 0 ? "-" : ""}${(absolute - remainder) / 100}.${String(remainder).padStart(2, "0")}`;
}
