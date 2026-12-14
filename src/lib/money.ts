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
  const absolute = Math.abs(assertPaise(paise));
  const remainder = absolute % 100;
  const rupees = (absolute - remainder) / 100;
  const sign = paise < 0 ? "-" : "";
  return `${sign}₹${indianGrouping.format(rupees)}.${String(remainder).padStart(2, "0")}`;
}
