import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { balancePaise, canCancelBill, netPaidPaise } from "@/lib/billing";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { amountInWords } from "@/lib/money-words";
import { BillActions } from "./bill-actions";
import { ReceiptPrinter } from "./receipt-printer";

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
  const paid = netPaidPaise(bill.payments);
  const balance = balancePaise(bill.totalPaise, bill.payments);
  const when = (date: Date) => format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-4">
      <ReceiptPrinter autoPrint={print === "1"}>
        <article className="space-y-3 border p-4 print:border-0 print:p-0">
          {hospital && (
            <header className="text-center">
              <h1 className="text-xl font-bold">{hospital.name}</h1>
              <p>{hospital.address}</p>
              <p>
                {hospital.phone} · {t("registrationNo")}: {hospital.registrationNo}
                {hospital.gstin ? ` · GSTIN: ${hospital.gstin}` : ""}
              </p>
            </header>
          )}
          <h2 className="border-y py-1 text-center font-semibold">{t("title")}</h2>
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
            <dt>{t("paid")}</dt>
            <dd>{formatPaise(paid)}</dd>
            {!cancelled && balance > 0 && (
              <>
                <dt className="font-semibold">{t("balance")}</dt>
                <dd className="font-semibold">{formatPaise(balance)}</dd>
              </>
            )}
          </dl>
          <p>{amountInWords(bill.totalPaise, hindi ? "hi" : "en")}</p>

          {bill.payments.length > 0 && (
            <ul className="border-t pt-1">
              {bill.payments.map((payment) => (
                <li key={payment.id} className="flex gap-2">
                  <span className="mr-auto">
                    {when(payment.at)} · {payment.kind === "REFUND" ? `${t("returned")} · ` : ""}
                    {modes(payment.mode)}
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
        balancePaise={cancelled ? 0 : balance}
        paidPaise={paid}
        canCollect={!cancelled && can(user.role, "payments:collect")}
        canCancel={canCancelBill(user, bill, new Date())}
      />
    </div>
  );
}
