import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ReceiptHeader } from "@/components/receipt-header";
import { ReceiptPrinter } from "@/components/receipt-printer";
import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { amountInWords } from "@/lib/money-words";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> };

/** The printed proof of one movement of money: an advance receipt, a refund slip or a payment. */
export default async function SlipPage({ params, searchParams }: Props) {
  await requirePageUser("bills:read");
  const [{ id }, { print }] = await Promise.all([params, searchParams]);

  const [payment, hospital] = await Promise.all([
    db.payment.findUnique({
      where: { id },
      include: {
        receivedBy: { select: { name: true } },
        bill: { include: { patient: true } },
        admission: { include: { patient: true } },
      },
    }),
    db.hospital.findFirst(),
  ]);
  const patient = payment?.admission?.patient ?? payment?.bill?.patient;
  if (!payment || !patient) notFound();

  const [t, patientText, modes, format, locale] = await Promise.all([
    getTranslations("receipt"),
    getTranslations("patient"),
    getTranslations("modes"),
    getFormatter(),
    getLocale(),
  ]);
  const refund = payment.kind === "REFUND";

  return (
    <div className="space-y-4">
      <ReceiptPrinter autoPrint={print === "1"}>
        <article className="space-y-3 border p-4 print:border-0 print:p-0">
          <ReceiptHeader hospital={hospital} />
          <h2 className="border-y py-1 text-center font-semibold">{t(`slipTitle.${payment.kind}`)}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3">
            <dt>{t("slipRef")}</dt>
            <dd className="font-semibold">{payment.id.slice(-8).toUpperCase()}</dd>
            <dt>{t("date")}</dt>
            <dd>{format.dateTime(payment.at, { dateStyle: "medium", timeStyle: "short" })}</dd>
            <dt>{t("patient")}</dt>
            <dd>
              {patient.name}, {patient.age} / {patientText(`sex.${patient.sex}`)}
            </dd>
            <dt>UHID</dt>
            <dd>
              {patient.uhid} · {patient.phone}
            </dd>
            {payment.admission && (
              <>
                <dt>{t("bed")}</dt>
                <dd>{payment.admission.bedLabel}</dd>
              </>
            )}
            {payment.bill && (
              <>
                <dt>{t("billNo")}</dt>
                <dd>{payment.bill.billNo}</dd>
              </>
            )}
            <dt>{t("mode")}</dt>
            <dd>
              {modes(payment.mode)}
              {payment.ref ? ` · ${payment.ref}` : ""}
            </dd>
          </dl>
          <p className="border-y py-2 text-right text-lg font-bold tabular-nums">{formatPaise(payment.amountPaise)}</p>
          <p>{amountInWords(payment.amountPaise, locale === "hi" ? "hi" : "en")}</p>
          <footer className="flex flex-wrap justify-between gap-4 pt-8">
            <p>{refund && `${t("patientSignature")}: ____________`}</p>
            <p>
              {refund ? t("returnedBy") : t("receivedBy")}: {payment.receivedBy.name}
            </p>
          </footer>
        </article>
      </ReceiptPrinter>
      {payment.admissionId && (
        <p className="print:hidden">
          <Link href={`/ipd/${payment.admissionId}`} className="text-primary underline underline-offset-4">
            {t("backToStay")}
          </Link>
        </p>
      )}
    </div>
  );
}
