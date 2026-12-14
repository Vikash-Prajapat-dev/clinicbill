/** CSV files for the accountant: a bill register, and vouchers that Tally can import. */
import type { PaymentKind, PaymentMode } from "@prisma/client";
import Papa from "papaparse";
import { istDate } from "@/lib/billing";
import { paiseToRupeeString } from "@/lib/money";
import { escapeCell } from "@/lib/services-csv";

/** The byte-order mark makes Excel read Hindi correctly. Escape typed text before calling. */
const csv = (fields: string[], data: string[][]) => `﻿${Papa.unparse({ fields, data })}\r\n`;

export type BillRow = {
  billNo: string;
  date: string;
  kind: string;
  status: string;
  patient: string;
  uhid: string;
  doctor: string;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  paidPaise: number;
  balancePaise: number;
  cancelReason: string;
  billedBy: string;
};

export function toBillsCsv(rows: BillRow[]): string {
  const fields = "bill_no,date,type,status,patient,uhid,doctor,subtotal,discount,total,paid,balance,cancel_reason,billed_by";
  // Only typed text is escaped, so a negative amount stays a number.
  const data = rows.map((r) => [
    r.billNo,
    r.date,
    r.kind,
    r.status,
    escapeCell(r.patient),
    r.uhid,
    escapeCell(r.doctor),
    paiseToRupeeString(r.subtotalPaise),
    paiseToRupeeString(r.discountPaise),
    paiseToRupeeString(r.totalPaise),
    paiseToRupeeString(r.paidPaise),
    paiseToRupeeString(r.balancePaise),
    escapeCell(r.cancelReason),
    escapeCell(r.billedBy),
  ]);
  return csv(fields.split(","), data);
}

type VoucherBill = {
  billNo: string;
  createdAt: Date;
  cancelledAt: Date | null;
  discountPaise: number;
  totalPaise: number;
  items: { category: string; amountPaise: number }[];
};

type VoucherPayment = { id: string; kind: PaymentKind; mode: PaymentMode; amountPaise: number; at: Date };

export type TallyRow = {
  date: string;
  type: "Sales" | "Credit Note" | "Receipt" | "Payment";
  number: string;
  ledger: string;
  paise: number;
  side: "Dr" | "Cr";
};

const DUES = "Patient Dues";
const MODE_LEDGER: Record<PaymentMode, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", INSURANCE: "Insurance / TPA" };
const tallyDate = (at: Date) => istDate(at).split("-").reverse().join("-");

function billRows(bill: VoucherBill, type: "Sales" | "Credit Note", at: Date): TallyRow[] {
  const income = new Map<string, number>();
  for (const item of bill.items) income.set(item.category, (income.get(item.category) ?? 0) + item.amountPaise);
  const [debit, credit] = type === "Sales" ? (["Dr", "Cr"] as const) : (["Cr", "Dr"] as const);
  const voucher = { date: tallyDate(at), type, number: bill.billNo };

  return [
    { ...voucher, ledger: DUES, paise: bill.totalPaise, side: debit },
    { ...voucher, ledger: "Discount Allowed", paise: bill.discountPaise, side: debit },
    ...[...income].map(([category, paise]) => ({ ...voucher, ledger: `Income - ${category}`, paise, side: credit })),
  ].filter((row) => row.paise !== 0);
}

/**
 * `bills` were made in the period (cancelled later or not) and `cancelled` were cancelled in it,
 * so a file exported earlier stays right.
 */
export function tallyRows(period: { bills: VoucherBill[]; cancelled: VoucherBill[]; payments: VoucherPayment[] }): TallyRow[] {
  return [
    ...period.bills.flatMap((bill) => billRows(bill, "Sales", bill.createdAt)),
    ...period.cancelled.flatMap((bill) => billRows(bill, "Credit Note", bill.cancelledAt ?? bill.createdAt)),
    ...period.payments.flatMap((p): TallyRow[] => {
      const refund = p.kind === "REFUND";
      const voucher = {
        date: tallyDate(p.at),
        type: refund ? ("Payment" as const) : ("Receipt" as const),
        number: p.id.slice(-8).toUpperCase(),
        paise: p.amountPaise,
      };
      return [
        { ...voucher, ledger: MODE_LEDGER[p.mode], side: refund ? "Cr" : "Dr" },
        { ...voucher, ledger: DUES, side: refund ? "Dr" : "Cr" },
      ];
    }),
  ];
}

export function toTallyCsv(rows: TallyRow[]): string {
  return csv(
    ["Voucher Date", "Voucher Type Name", "Voucher Number", "Ledger Name", "Ledger Amount", "Ledger Amount Dr/Cr"],
    rows.map((r) => [r.date, r.type, r.number, escapeCell(r.ledger), paiseToRupeeString(r.paise), r.side]),
  );
}
