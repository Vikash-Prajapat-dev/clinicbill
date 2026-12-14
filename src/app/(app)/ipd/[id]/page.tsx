import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { settle, stayDays, stayLines } from "@/lib/ipd";
import { formatPaise } from "@/lib/money";
import { readDiscountLimits } from "@/lib/validation/settings";
import { AddCharge, AdvanceForm, DischargeForm, InterimButton, RemoveCharge } from "./stay-actions";

export default async function AdmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser("ipd:read");
  const { id } = await params;

  const [admission, services, hospital] = await Promise.all([
    db.admission.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: { select: { name: true } },
        charges: { where: { removedAt: null }, orderBy: { at: "asc" } },
        bills: { orderBy: { createdAt: "desc" } },
        payments: { orderBy: { at: "asc" } },
      },
    }),
    db.service.findMany({
      where: { active: true },
      select: { id: true, nameEn: true, nameHi: true, category: true, ratePaise: true },
      orderBy: [{ category: "asc" }, { nameEn: "asc" }],
    }),
    db.hospital.findFirst({ select: { settings: true } }),
  ]);
  if (!admission) notFound();

  const [t, billing, modes, receipt, format, locale] = await Promise.all([
    getTranslations("ipd"),
    getTranslations("billing"),
    getTranslations("modes"),
    getTranslations("receipt"),
    getFormatter(),
    getLocale(),
  ]);
  const hindi = locale === "hi";
  const when = (date: Date) => format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });

  const { patient } = admission;
  const admitted = admission.status === "ADMITTED";
  const finalBill = admission.bills.find((b) => b.kind === "IPD_FINAL" && b.status === "ACTIVE");
  const days = stayDays(admission.admittedAt, admission.dischargedAt ?? new Date());
  const daily = stayLines(admission, [], days);
  const subtotalPaise = [...daily, ...admission.charges].reduce((sum, l) => sum + l.ratePaise * l.qty, 0);
  const { paidPaise } = settle(subtotalPaise, admission.payments);

  const canManage = can(user.role, "ipd:manage");
  const open = canManage && !finalBill;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">{patient.name}</h1>
        <Badge variant={admitted ? "default" : "secondary"}>{admitted ? t("ADMITTED") : t("DISCHARGED")}</Badge>
      </div>
      <p className="text-muted-foreground text-sm">
        {patient.uhid} · {patient.phone} · {t("bed")} {admission.bedLabel} · {t("admitted")} {when(admission.admittedAt)}
        {admission.dischargedAt ? ` · ${t("discharged")} ${when(admission.dischargedAt)}` : ""}
        {admission.doctor ? ` · ${admission.doctor.name}` : ""}
      </p>

      {finalBill && (
        <p className="bg-accent text-accent-foreground rounded-md p-3 text-sm">
          {t("finalMade")}{" "}
          <Link href={`/bills/${finalBill.id}`} className="font-semibold underline underline-offset-4">
            {finalBill.billNo}
          </Link>{" "}
          · {formatPaise(finalBill.totalPaise)}
        </p>
      )}

      {!finalBill && (
        <>
          <h2 className="text-lg font-medium">{t("running", { days })}</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{billing("service")}</TableHead>
                <TableHead className="text-right">{billing("rate")}</TableHead>
                <TableHead className="text-right">{billing("qty")}</TableHead>
                <TableHead className="text-right">{billing("amount")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody className="tabular-nums">
              {daily.map((line, i) => (
                <TableRow key={`daily-${i}`}>
                  <TableCell>{(hindi && line.nameHi) || line.name}</TableCell>
                  <TableCell className="text-right">{formatPaise(line.ratePaise)}</TableCell>
                  <TableCell className="text-right">{line.qty}</TableCell>
                  <TableCell className="text-right">{formatPaise(line.ratePaise * line.qty)}</TableCell>
                  <TableCell />
                </TableRow>
              ))}
              {admission.charges.map((charge) => (
                <TableRow key={charge.id}>
                  <TableCell>
                    {(hindi && charge.nameHi) || charge.name}{" "}
                    <span className="text-muted-foreground text-xs">{when(charge.at)}</span>
                  </TableCell>
                  <TableCell className="text-right">{formatPaise(charge.ratePaise)}</TableCell>
                  <TableCell className="text-right">{charge.qty}</TableCell>
                  <TableCell className="text-right">{formatPaise(charge.ratePaise * charge.qty)}</TableCell>
                  <TableCell>{open && <RemoveCharge admissionId={id} chargeId={charge.id} />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {open && <AddCharge admissionId={id} services={services} />}

          <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-right tabular-nums">
            <dt>{t("soFar")}</dt>
            <dd className="font-semibold">{formatPaise(subtotalPaise)}</dd>
            <dt>{t("held")}</dt>
            <dd>{formatPaise(paidPaise)}</dd>
            <dt className="font-semibold">{paidPaise > subtotalPaise ? t("excess") : billing("balance")}</dt>
            <dd className="font-semibold">{formatPaise(Math.abs(subtotalPaise - paidPaise))}</dd>
          </dl>
        </>
      )}

      {admission.payments.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-lg font-medium">{t("money")}</h2>
          <ul className="divide-y rounded-md border text-sm">
            {admission.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap gap-2 p-2">
                <span className="mr-auto">
                  {when(p.at)} · {receipt(`kind.${p.kind}`)} · {modes(p.mode)}
                  {p.ref ? ` · ${p.ref}` : ""}
                </span>
                <span className="tabular-nums">{formatPaise(p.amountPaise)}</span>
                <Link href={`/slips/${p.id}`} className="text-primary underline underline-offset-4">
                  {t("slip")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {admitted && can(user.role, "payments:collect") && <AdvanceForm admissionId={id} />}

      {open && (
        <div className="flex flex-wrap items-start gap-3">
          {admitted && <InterimButton admissionId={id} />}
          <DischargeForm
            admissionId={id}
            subtotalPaise={subtotalPaise}
            heldPaise={paidPaise}
            limits={readDiscountLimits(hospital?.settings)}
            role={user.role === "ADMIN" ? "ADMIN" : "CLERK"}
            again={!admitted}
          />
        </div>
      )}

      {admission.bills.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-lg font-medium">{t("bills")}</h2>
          <ul className="divide-y rounded-md border text-sm">
            {admission.bills.map((b) => (
              <li key={b.id} className="flex flex-wrap gap-2 p-2">
                <Link href={`/bills/${b.id}`} className="text-primary mr-auto underline underline-offset-4">
                  {b.billNo}
                </Link>
                <span>
                  {receipt(`billKind.${b.kind}`)}
                  {b.status === "CANCELLED" ? ` · ${receipt("cancelled")}` : ""} · {when(b.createdAt)}
                </span>
                <span className="tabular-nums">{formatPaise(b.totalPaise)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
