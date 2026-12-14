import { getFormatter, getTranslations } from "next-intl/server";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { istDate, netPaidPaise } from "@/lib/billing";
import { dayKey } from "@/lib/day-close";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { readRange } from "@/lib/reports";
import { CloseForm } from "./close-form";

const amount = "text-right tabular-nums";

export default async function DayClosePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requirePageUser("day:close");
  const [params, t, format] = await Promise.all([searchParams, getTranslations("dayClose"), getFormatter()]);
  const today = istDate(new Date());
  const picked = readRange(params.date, params.date);
  const { from: date, start, end } = picked.from > today ? readRange() : picked;

  const [closed, cash, history] = await Promise.all([
    db.dayClose.findUnique({ where: { date: dayKey(date) }, include: { closedBy: { select: { name: true } } } }),
    db.payment.findMany({ where: { mode: "CASH", at: { gte: start, lt: end } }, select: { kind: true, amountPaise: true, at: true } }),
    db.dayClose.findMany({ include: { closedBy: { select: { name: true } } }, orderBy: { date: "desc" }, take: 31 }),
  ]);
  const expectedPaise = netPaidPaise(cash);
  // Money taken after the drawer was counted is not in that count.
  const late = closed ? cash.filter((payment) => payment.at > closed.closedAt) : [];
  const day = (value: Date) => format.dateTime(value, { dateStyle: "medium", timeZone: "UTC" });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <form className="flex items-end gap-3">
        <Field label={t("date")} name="date" type="date" max={today} defaultValue={date} />
        <Button type="submit" variant="outline">
          {t("show")}
        </Button>
      </form>

      {closed ? (
        <div className="space-y-1 rounded-md border p-4">
          <p className="font-medium">
            {t("closedBy", {
              name: closed.closedBy.name,
              at: format.dateTime(closed.closedAt, { dateStyle: "medium", timeStyle: "short" }),
            })}
          </p>
          <p>{t("expectedIs", { amount: formatPaise(closed.expectedCashPaise) })}</p>
          <p>{t("countedIs", { amount: formatPaise(closed.countedCashPaise) })}</p>
          <p>{t("difference", { amount: formatPaise(closed.countedCashPaise - closed.expectedCashPaise) })}</p>
          {closed.note && <p>{t("noteIs", { note: closed.note })}</p>}
          {late.length > 0 && (
            <p role="alert" className="text-destructive font-medium">
              {t("late", { count: late.length, amount: formatPaise(netPaidPaise(late)) })}
            </p>
          )}
        </div>
      ) : (
        <CloseForm key={`${date}:${expectedPaise}`} date={date} expectedPaise={expectedPaise} />
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("history")}</h2>
        {history.length === 0 ? (
          <p className="text-muted-foreground">{t("noHistory")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("date")}</TableHead>
                <TableHead className="text-right">{t("expected")}</TableHead>
                <TableHead className="text-right">{t("counted")}</TableHead>
                <TableHead className="text-right">{t("differenceHead")}</TableHead>
                <TableHead>{t("note")}</TableHead>
                <TableHead>{t("by")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{day(row.date)}</TableCell>
                  <TableCell className={amount}>{formatPaise(row.expectedCashPaise)}</TableCell>
                  <TableCell className={amount}>{formatPaise(row.countedCashPaise)}</TableCell>
                  <TableCell className={amount}>{formatPaise(row.countedCashPaise - row.expectedCashPaise)}</TableCell>
                  <TableCell className="whitespace-normal">{row.note}</TableCell>
                  <TableCell>{row.closedBy.name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
