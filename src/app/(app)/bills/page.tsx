import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { BillStatus, Prisma } from "@prisma/client";
import { Field, SelectField } from "@/components/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { balancePaise, istDate, istDayRange } from "@/lib/billing";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";

const LIMIT = 200;

type Params = { from?: string; to?: string; status?: string; q?: string };

export default async function BillsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePageUser("bills:read");
  const [params, t, format] = await Promise.all([searchParams, getTranslations("bills"), getFormatter()]);

  const today = istDate(new Date());
  const q = String(params.q ?? "").trim().slice(0, 30);
  const from = istDayRange(String(params.from ?? "")) ? params.from! : today;
  const to = istDayRange(String(params.to ?? "")) ? params.to! : today;
  const status = params.status === "ACTIVE" || params.status === "CANCELLED" ? (params.status as BillStatus) : undefined;

  // A search looks across all dates, so an old due can be found by phone number.
  const where: Prisma.BillWhereInput = {
    status,
    ...(q
      ? {
          OR: [
            { billNo: { contains: q, mode: "insensitive" } },
            { patient: { phone: { startsWith: q } } },
            { patient: { uhid: { equals: q.toUpperCase() } } },
          ],
        }
      : { createdAt: { gte: istDayRange(from)!.start, lt: istDayRange(to)!.end } }),
  };

  const bills = await db.bill.findMany({
    where,
    include: { patient: { select: { name: true, uhid: true } }, payments: { select: { kind: true, amountPaise: true } } },
    orderBy: { createdAt: "desc" },
    take: LIMIT + 1,
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <form className="grid items-end gap-3 sm:grid-cols-5">
        <Field label={t("search")} name="q" defaultValue={q} />
        <Field label={t("from")} name="from" type="date" defaultValue={from} />
        <Field label={t("to")} name="to" type="date" defaultValue={to} />
        <SelectField label={t("status")} name="status" defaultValue={status ?? ""}>
          <option value="">{t("all")}</option>
          <option value="ACTIVE">{t("ACTIVE")}</option>
          <option value="CANCELLED">{t("CANCELLED")}</option>
        </SelectField>
        <Button type="submit">{t("show")}</Button>
      </form>
      <p className="text-muted-foreground text-xs">{t("searchHint")}</p>

      {bills.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("billNo")}</TableHead>
              <TableHead>{t("date")}</TableHead>
              <TableHead>{t("patient")}</TableHead>
              <TableHead className="text-right">{t("total")}</TableHead>
              <TableHead className="text-right">{t("balance")}</TableHead>
              <TableHead>{t("status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.slice(0, LIMIT).map((bill) => (
              <TableRow key={bill.id}>
                <TableCell>
                  <Link href={`/bills/${bill.id}`} className="text-primary underline underline-offset-4">
                    {bill.billNo}
                  </Link>
                  {bill.kind !== "OPD" && <span className="text-muted-foreground ml-2 text-xs">{t(bill.kind)}</span>}
                </TableCell>
                <TableCell>{format.dateTime(bill.createdAt, { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                <TableCell>
                  {bill.patient.name} <span className="text-muted-foreground">{bill.patient.uhid}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatPaise(bill.totalPaise)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {bill.status === "CANCELLED" || bill.kind === "IPD_INTERIM"
                    ? "—"
                    : formatPaise(balancePaise(bill.totalPaise, bill.payments))}
                </TableCell>
                <TableCell>
                  <Badge variant={bill.status === "ACTIVE" ? "default" : "secondary"}>{t(bill.status)}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {bills.length > LIMIT && <p className="text-muted-foreground text-sm">{t("truncated", { limit: LIMIT })}</p>}
    </div>
  );
}
