/** What the counter took and billed. Money is counted the day it moved, bills the day they were made. */
import type { PaymentKind, PaymentMode } from "@prisma/client";
import { istDate, istDayRange, netPaidPaise } from "@/lib/billing";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/http";

export const MODES = ["CASH", "UPI", "CARD", "INSURANCE"] as const satisfies readonly PaymentMode[];

/** Two IST days, inclusive. Anything missing or unreadable is today: for screens. */
export function readRange(from?: string, to?: string, now = new Date()) {
  const today = istDate(now);
  const first = from && istDayRange(from) ? from : today;
  const last = to && istDayRange(to) ? to : today;
  return { from: first, to: last, start: istDayRange(first)!.start, end: istDayRange(last)!.end };
}

/** For the API, a mistyped date is an error, not a report on some other day. */
export function requireRange(params: URLSearchParams) {
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if (!istDayRange(from) || !istDayRange(to) || from > to) {
    throw new ApiError(400, "VALIDATION_ERROR", "Give from and to as YYYY-MM-DD");
  }
  return readRange(from, to);
}

type ModeTotals = Record<PaymentMode, number> & { total: number };
const noMoney = (): ModeTotals => ({ CASH: 0, UPI: 0, CARD: 0, INSURANCE: 0, total: 0 });

export function summariseMoney(payments: { kind: PaymentKind; mode: PaymentMode; amountPaise: number; at: Date }[]) {
  const days = new Map<string, ModeTotals>();
  const totals = noMoney();
  let receivedPaise = 0;
  let refundedPaise = 0;

  for (const payment of payments) {
    const date = istDate(payment.at);
    const day = days.get(date) ?? noMoney();
    days.set(date, day);
    const signed = netPaidPaise([payment]);
    for (const row of [day, totals]) {
      row[payment.mode] += signed;
      row.total += signed;
    }
    if (payment.kind === "REFUND") refundedPaise += payment.amountPaise;
    else receivedPaise += payment.amountPaise;
  }

  const sorted = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, row]) => ({ date, ...row }));
  return { days: sorted, totals, receivedPaise, refundedPaise };
}

type BilledBill = {
  discountPaise: number;
  totalPaise: number;
  doctor: { name: string } | null;
  items: { category: string; amountPaise: number }[];
};

/** Pass only live, non-interim bills. Categories less discount equals the amount billed. */
export function summariseBilling(bills: BilledBill[]) {
  const categories = new Map<string, number>();
  const doctors = new Map<string | null, { bills: number; paise: number }>();
  let discountPaise = 0;
  let billedPaise = 0;

  for (const bill of bills) {
    discountPaise += bill.discountPaise;
    billedPaise += bill.totalPaise;
    for (const { category, amountPaise } of bill.items) {
      categories.set(category, (categories.get(category) ?? 0) + amountPaise);
    }
    const name = bill.doctor?.name ?? null;
    const row = doctors.get(name) ?? { bills: 0, paise: 0 };
    doctors.set(name, { bills: row.bills + 1, paise: row.paise + bill.totalPaise });
  }

  return {
    categories: [...categories].sort(([a], [b]) => a.localeCompare(b)).map(([category, paise]) => ({ category, paise })),
    // "Not recorded" goes last.
    doctors: [...doctors]
      .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
      .map(([name, row]) => ({ name, ...row })),
    discountPaise,
    billedPaise,
    billCount: bills.length,
  };
}

export async function collectionReport(start: Date, end: Date) {
  const range = { gte: start, lt: end };
  const [payments, bills] = await Promise.all([
    db.payment.findMany({ where: { at: range }, select: { kind: true, mode: true, amountPaise: true, at: true } }),
    db.bill.findMany({
      where: { createdAt: range, status: "ACTIVE", kind: { not: "IPD_INTERIM" } },
      select: {
        discountPaise: true,
        totalPaise: true,
        doctor: { select: { name: true } },
        items: { select: { category: true, amountPaise: true } },
      },
    }),
  ]);
  return { money: summariseMoney(payments), billing: summariseBilling(bills) };
}

export const AGE_BUCKETS = ["0-7", "8-30", "31-90", "90+"] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar days in India since the bill. */
export function ageBucket(billedAt: Date, now: Date): (typeof AGE_BUCKETS)[number] {
  const days = (Date.parse(istDate(now)) - Date.parse(istDate(billedAt))) / DAY_MS;
  if (days <= 7) return "0-7";
  if (days <= 30) return "8-30";
  return days <= 90 ? "31-90" : "90+";
}

/** Live bills that are not settled: positive is owed to the hospital, negative to the patient. */
export async function openBalances() {
  const rows = await db.$queryRaw<{ id: string; balance: bigint }[]>`
    SELECT b."id", b."total_paise" - COALESCE(SUM(CASE WHEN p."kind" = 'REFUND' THEN -p."amount_paise"
                                                       ELSE p."amount_paise" END), 0) AS "balance"
    FROM "bills" b LEFT JOIN "payments" p ON p."bill_id" = b."id"
    WHERE b."status" = 'ACTIVE' AND b."kind" <> 'IPD_INTERIM'
    GROUP BY b."id"
    HAVING b."total_paise" <> COALESCE(SUM(CASE WHEN p."kind" = 'REFUND' THEN -p."amount_paise"
                                               ELSE p."amount_paise" END), 0)`;
  const balances = new Map(rows.map((row) => [row.id, Number(row.balance)]));
  const bills = await db.bill.findMany({
    where: { id: { in: [...balances.keys()] } },
    select: {
      id: true,
      billNo: true,
      createdAt: true,
      patient: { select: { name: true, uhid: true, phone: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return bills.map((bill) => ({ ...bill, balancePaise: balances.get(bill.id)! }));
}
