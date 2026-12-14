import { getFormatter, getTranslations } from "next-intl/server";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { formatPaise } from "@/lib/money";
import { collectionReport, MODES, readRange } from "@/lib/reports";

type Params = { from?: string; to?: string };

const amount = "text-right tabular-nums";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePageUser("reports:read");
  const [params, t, modes, categories, format] = await Promise.all([
    searchParams,
    getTranslations("reports"),
    getTranslations("modes"),
    getTranslations("categories"),
    getFormatter(),
  ]);
  const { from, to, start, end } = readRange(params.from, params.to);
  const { money, billing } = await collectionReport(start, end);
  const range = `from=${from}&to=${to}`;
  const day = (date: string) => format.dateTime(new Date(`${date}T00:00:00+05:30`), { dateStyle: "medium" });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <form className="grid items-end gap-3 sm:grid-cols-5">
        <Field label={t("from")} name="from" type="date" defaultValue={from} />
        <Field label={t("to")} name="to" type="date" defaultValue={to} />
        <Button type="submit">{t("show")}</Button>
        <Button variant="outline" asChild>
          <a href={`/api/export/bills.csv?${range}`}>{t("billsCsv")}</a>
        </Button>
        <Button variant="outline" asChild>
          <a href={`/api/export/tally.csv?${range}`}>{t("tallyCsv")}</a>
        </Button>
      </form>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("collections")}</h2>
        <p className="text-muted-foreground text-sm">{t("collectionsNote")}</p>
        {money.days.length === 0 ? (
          <p className="text-muted-foreground">{t("noMoney")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("date")}</TableHead>
                {MODES.map((mode) => (
                  <TableHead key={mode} className="text-right">
                    {modes(mode)}
                  </TableHead>
                ))}
                <TableHead className="text-right">{t("total")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {money.days.map((row) => (
                <TableRow key={row.date}>
                  <TableCell>{day(row.date)}</TableCell>
                  {MODES.map((mode) => (
                    <TableCell key={mode} className={amount}>
                      {formatPaise(row[mode])}
                    </TableCell>
                  ))}
                  <TableCell className={amount}>{formatPaise(row.total)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="font-semibold">
                <TableCell>{t("total")}</TableCell>
                {MODES.map((mode) => (
                  <TableCell key={mode} className={amount}>
                    {formatPaise(money.totals[mode])}
                  </TableCell>
                ))}
                <TableCell className={amount}>{formatPaise(money.totals.total)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
        <p className="text-sm">
          {t("received", { amount: formatPaise(money.receivedPaise) })} · {t("refunded", { amount: formatPaise(money.refundedPaise) })}
        </p>
      </section>

      <p className="text-muted-foreground text-sm">{t("billingNote", { count: billing.billCount })}</p>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t("byCategory")}</h2>
          <Table>
            <TableBody>
              {billing.categories.map((row) => (
                <TableRow key={row.category}>
                  <TableCell>{categories.has(row.category) ? categories(row.category) : row.category}</TableCell>
                  <TableCell className={amount}>{formatPaise(row.paise)}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell>{t("lessDiscount")}</TableCell>
                <TableCell className={amount}>{formatPaise(-billing.discountPaise)}</TableCell>
              </TableRow>
              <TableRow className="font-semibold">
                <TableCell>{t("billed")}</TableCell>
                <TableCell className={amount}>{formatPaise(billing.billedPaise)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t("byDoctor")}</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("doctor")}</TableHead>
                <TableHead className="text-right">{t("bills")}</TableHead>
                <TableHead className="text-right">{t("billed")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {billing.doctors.map((row) => (
                <TableRow key={row.name ?? ""}>
                  <TableCell>{row.name ?? t("noDoctor")}</TableCell>
                  <TableCell className={amount}>{row.bills}</TableCell>
                  <TableCell className={amount}>{formatPaise(row.paise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>
    </div>
  );
}
