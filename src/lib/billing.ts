/** Pure billing rules. Totals, discounts and amount in words arrive in Phase 3. */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const APRIL = 3; // zero-based month

/** Indian financial year (1 April to 31 March) in IST, e.g. "2026-27". */
export function financialYear(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const startYear = ist.getUTCMonth() >= APRIL ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** ("2026-27", 1) -> "CB/2026-27/0001" */
export function formatBillNo(fy: string, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError(`Bill sequence must be a positive integer: ${sequence}`);
  }
  return `CB/${fy}/${String(sequence).padStart(4, "0")}`;
}
