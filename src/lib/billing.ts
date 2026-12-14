/** Pure billing rules: totals, discounts, balances, dates and bill numbers. No database here. */
import type { BillStatus, PaymentKind, Role } from "@prisma/client";
import { assertPaise, MAX_PAISE } from "./money";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const APRIL = 3; // zero-based month

export const MAX_QTY = 999;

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

/** The calendar day in India, as "YYYY-MM-DD". */
export function istDate(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight to midnight IST for "YYYY-MM-DD"; null if that is not a real date. */
export function istDayRange(day: string): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const start = new Date(`${day}T00:00:00+05:30`);
  if (Number.isNaN(start.getTime()) || istDate(start) !== day) return null;
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** A share of an amount in basis points (1000 = 10%), half a paisa rounded up. Integer maths only. */
export function percentOfPaise(paise: number, basisPoints: number): number {
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10_000) {
    throw new RangeError(`Percent must be 0 to 100: ${basisPoints} basis points`);
  }
  const scaled = assertPaise(paise) * basisPoints + 5_000;
  return (scaled - (scaled % 10_000)) / 10_000;
}

export type Discount = { type: "amount"; paise: number } | { type: "percent"; basisPoints: number };

export type BillLine = { ratePaise: number; qty: number };

export function computeBill(lines: readonly BillLine[], discount?: Discount) {
  if (lines.length === 0) throw new RangeError("A bill needs at least one item");

  const amounts = lines.map(({ ratePaise, qty }) => {
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new RangeError(`Bad quantity: ${qty}`);
    if (ratePaise < 0) throw new RangeError(`Bad rate: ${ratePaise}`);
    return assertPaise(assertPaise(ratePaise) * qty);
  });
  const subtotalPaise = assertPaise(amounts.reduce((sum, amount) => sum + amount, 0));

  let discountPaise = 0;
  if (discount?.type === "percent") discountPaise = percentOfPaise(subtotalPaise, discount.basisPoints);
  if (discount?.type === "amount") discountPaise = assertPaise(discount.paise);
  if (discountPaise < 0 || discountPaise > subtotalPaise) {
    throw new RangeError("Discount must be between nothing and the subtotal");
  }

  return { amounts, subtotalPaise, discountPaise, totalPaise: subtotalPaise - discountPaise };
}

export type DiscountDecision = "OK" | "NEEDS_OVERRIDE" | "TOO_HIGH";

/** A clerk over their limit needs an admin's approval; nobody may pass the admin's limit. */
export function checkDiscount(
  role: "ADMIN" | "CLERK",
  subtotalPaise: number,
  discountPaise: number,
  limits: { CLERK: number; ADMIN: number },
): DiscountDecision {
  const within = (percent: number) => discountPaise <= percentOfPaise(subtotalPaise, percent * 100);
  if (within(limits[role])) return "OK";
  return role === "CLERK" && within(limits.ADMIN) ? "NEEDS_OVERRIDE" : "TOO_HIGH";
}

type PaymentLine = { kind: PaymentKind; amountPaise: number };

/** Money kept: received (payments and advances) less money returned. */
export function netPaidPaise(payments: readonly PaymentLine[]): number {
  return payments.reduce((sum, p) => sum + (p.kind === "REFUND" ? -p.amountPaise : p.amountPaise), 0);
}

export function balancePaise(totalPaise: number, payments: readonly PaymentLine[]): number {
  const balance = totalPaise - netPaidPaise(payments);
  if (Math.abs(balance) > MAX_PAISE) throw new RangeError("Balance out of range");
  return balance;
}

/** ADMIN: any active bill. CLERK: only their own, only on the day they made it. */
export function canCancelBill(
  user: { id: string; role: Role },
  bill: { status: BillStatus; createdById: string; createdAt: Date },
  now: Date,
): boolean {
  if (bill.status !== "ACTIVE") return false;
  if (user.role === "ADMIN") return true;
  return user.role === "CLERK" && bill.createdById === user.id && istDate(bill.createdAt) === istDate(now);
}
