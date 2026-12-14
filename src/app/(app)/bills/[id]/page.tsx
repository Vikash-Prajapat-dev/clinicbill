import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ReceiptHeader } from "@/components/receipt-header";
import { ReceiptPrinter } from "@/components/receipt-printer";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { balancePaise, canCancelBill, netPaidPaise } from "@/lib/billing";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { amountInWords } from "@/lib/money-words";
import { BillActions } from "./bill-actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> };

export default async function BillPage({ params, searchParams }: Props) {
  const user = await requirePageUser("bills:read");
  const [{ id }, { print }] = await Promise.all([params, searchParams]);

  const [bill, hospital] = await Promise.all([
    db.bill.findUnique({
      where: { id },
      include: {
        patient: true,
        items: true,
        payments: { orderBy: { at: "asc" } },
        doctor: { select: { name: true } },
        createdBy: { select: { name: true } },
        admission: { include: { payments: true } },
      },
    }),
    db.hospital.findFirst(),
  ]);
  if (!bill) notFound();

  const [t, patient, modes, format, locale] = await Promise.all([
    getTranslations("receipt"),
    getTranslations("patient"),
    getTranslations("modes"),
    getFormatter(),
    getLocale(),
  ]);
  const hindi = locale === "hi";
  const cancelled = bill.status === "CANCELLED";
  const interim = bill.kind === "IPD_INTERIM";
  const { admission } = bill;
  // An interim bill has no payments of its own: it shows what was held when it was printed.
  const payments = interim ? (admission?.payments ?? []).filter((p) => p.at <= bill.createdAt) : bill.payments;
  const paid = netPaidPaise(payments);
  const balance = balancePaise(bill.totalPaise, payments);
  // A cancelled final bill hands its money back to the admission, so it shows none.
  const showMoney = !(cancelled && bill.kind === "IPD_FINAL");
  const when = (date: Date) => format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-4">
      <ReceiptPrinter autoPrint={print === "1"}>
        <article className="space-y-3 border p-4 print:border-0 print:p-0">
          <ReceiptHeader hospital={hospital} />
          <h2 className="border-y py-1 text-center font-semibold">{t(`billKind.${bill.kind}`)}</h2>
          {cancelled && (
            <p className="border-destructive text-destructive border-2 p-2 text-center font-bold">
              {t("cancelled")} · {bill.cancelReason}
            </p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3">
            <dt>{t("billNo")}</dt>
            <dd className="font-semibold">{bill.billNo}</dd>
            <dt>{t("date")}</dt>
            <dd>{when(bill.createdAt)}</dd>
            <dt>{t("patient")}</dt>
            <dd>
              {bill.patient.name}, {bill.patient.age} / {patient(`sex.${bill.patient.sex}`)}
            </dd>
            <dt>UHID</dt>
            <dd>
              {bill.patient.uhid} · {bill.patient.phone}
            </dd>
            {bill.doctor && (
              <>
                <dt>{t("doctor")}</dt>
                <dd>{bill.doctor.name}</dd>
              </>
            )}
            {admission && (
              <>
                <dt>{t("bed")}</dt>
                <dd>{admission.bedLabel}</dd>
                <dt>{t("admitted")}</dt>
                <dd>{when(admission.admittedAt)}</dd>
                {bill.kind === "IPD_FINAL" && admission.dischargedAt && (
                  <>
                    <dt>{t("discharged")}</dt>
                    <dd>{when(admission.dischargedAt)}</dd>
                  </>
                )}
              </>
            )}
          </dl>

          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className="py-1 text-left">{t("service")}</th>
                <th className="py-1 text-right">{t("qty")}</th>
                <th className="py-1 text-right">{t("rate")}</th>
                <th className="py-1 text-right">{t("amount")}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {bill.items.map((item) => (
                <tr key={item.id} className="break-inside-avoid border-b align-top">
                  <td className="py-1">{(hindi && item.nameHi) || item.name}</td>
                  <td className="py-1 text-right">{item.qty}</td>
                  <td className="py-1 text-right">{formatPaise(item.ratePaise)}</td>
                  <td className="py-1 text-right">{formatPaise(item.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="ml-auto grid w-fit grid-cols-2 gap-x-6 text-right tabular-nums">
            {bill.discountPaise > 0 && (
              <>
                <dt>{t("subtotal")}</dt>
                <dd>{formatPaise(bill.subtotalPaise)}</dd>
                <dt>{t("discount")}</dt>
                <dd>{formatPaise(bill.discountPaise)}</dd>
              </>
            )}
            <dt className="font-bold">{t("total")}</dt>
            <dd className="font-bold">{formatPaise(bill.totalPaise)}</dd>
            {showMoney && (
              <>
                <dt>{t("paid")}</dt>
                <dd>{formatPaise(paid)}</dd>
              </>
            )}
            {!cancelled && balance !== 0 && (
              <>
                <dt className="font-semibold">{balance > 0 ? t("balance") : t("refundDue")}</dt>
                <dd className="font-semibold">{formatPaise(Math.abs(balance))}</dd>
              </>
            )}
          </dl>
          <p>{amountInWords(bill.totalPaise, hindi ? "hi" : "en")}</p>
          {interim && <p className="font-semibold">{t("interimNote")}</p>}

          {payments.length > 0 && (
            <ul className="border-t pt-1">
              {payments.map((payment) => (
                <li key={payment.id} className="flex gap-2">
                  <span className="mr-auto">
                    {when(payment.at)} · {t(`kind.${payment.kind}`)} · {modes(payment.mode)}
                    {payment.ref ? ` · ${payment.ref}` : ""}
                  </span>
                  <span className="tabular-nums">{formatPaise(payment.amountPaise)}</span>
                </li>
              ))}
            </ul>
          )}

          <footer className="space-y-2 pt-4">
            <p className="text-right">
              {t("billedBy")}: {bill.createdBy.name}
            </p>
            {hospital?.billFooter && <p className="text-center">{hospital.billFooter}</p>}
          </footer>
        </article>
      </ReceiptPrinter>

      <BillActions
        billId={bill.id}
        balancePaise={cancelled || interim ? 0 : balance}
        paidPaise={interim ? 0 : paid}
        canCollect={!cancelled && !interim && can(user.role, "payments:collect")}
        canCancel={canCancelBill(user, bill, new Date())}
        canRefund={!cancelled && !interim && can(user.role, "refunds:create")}
        keepsMoneyOnCancel={bill.kind === "IPD_FINAL"}
      />

      {admission && (
        <p className="print:hidden">
          <Link href={`/ipd/${admission.id}`} className="text-primary underline underline-offset-4">
            {t("backToStay")}
          </Link>
        </p>
      )}
    </div>
  );
}
