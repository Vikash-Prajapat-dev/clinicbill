import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { formatPaise } from "@/lib/money";
import { AGE_BUCKETS, ageBucket, openBalances } from "@/lib/reports";
import { CollectButton } from "./collect-button";

const amount = "text-right tabular-nums";

export default async function DuesPage() {
  const user = await requirePageUser("bills:read");
  const [t, format, open] = await Promise.all([getTranslations("dues"), getFormatter(), openBalances()]);
  const now = new Date();
  const canCollect = can(user.role, "payments:collect");

  const dues = open.filter((bill) => bill.balancePaise > 0).map((bill) => ({ ...bill, age: ageBucket(bill.createdAt, now) }));
  const owedBack = open.filter((bill) => bill.balancePaise < 0);
  const sum = (bills: { balancePaise: number }[]) => bills.reduce((total, bill) => total + bill.balancePaise, 0);

  const billLink = (bill: { id: string; billNo: string }) => (
    <Link href={`/bills/${bill.id}`} className="text-primary underline underline-offset-4">
      {bill.billNo}
    </Link>
  );
  const billed = (at: Date) => format.dateTime(at, { dateStyle: "medium" });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <dl className="grid gap-3 sm:grid-cols-5">
        {AGE_BUCKETS.map((bucket) => (
          <div key={bucket} className="rounded-md border p-3">
            <dt className="text-muted-foreground text-sm">{t("days", { range: bucket })}</dt>
            <dd className="font-semibold tabular-nums">{formatPaise(sum(dues.filter((bill) => bill.age === bucket)))}</dd>
          </div>
        ))}
        <div className="rounded-md border p-3">
          <dt className="text-muted-foreground text-sm">{t("totalDue")}</dt>
          <dd className="font-semibold tabular-nums">{formatPaise(sum(dues))}</dd>
        </div>
      </dl>

      {dues.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("billNo")}</TableHead>
              <TableHead>{t("date")}</TableHead>
              <TableHead>{t("patient")}</TableHead>
              <TableHead>{t("phone")}</TableHead>
              <TableHead className="text-right">{t("balance")}</TableHead>
              {canCollect && <TableHead>{t("collectHead")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {dues.map((bill) => (
              <TableRow key={bill.id}>
                <TableCell>{billLink(bill)}</TableCell>
                <TableCell>{billed(bill.createdAt)}</TableCell>
                <TableCell>
                  {bill.patient.name} <span className="text-muted-foreground">{bill.patient.uhid}</span>
                </TableCell>
                <TableCell>{bill.patient.phone}</TableCell>
                <TableCell className={amount}>{formatPaise(bill.balancePaise)}</TableCell>
                {canCollect && (
                  <TableCell>
                    <CollectButton key={bill.balancePaise} billId={bill.id} billNo={bill.billNo} balancePaise={bill.balancePaise} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {owedBack.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t("owedBack")}</h2>
          <Table>
            <TableBody>
              {owedBack.map((bill) => (
                <TableRow key={bill.id}>
                  <TableCell>{billLink(bill)}</TableCell>
                  <TableCell>{billed(bill.createdAt)}</TableCell>
                  <TableCell>
                    {bill.patient.name} <span className="text-muted-foreground">{bill.patient.uhid}</span>
                  </TableCell>
                  <TableCell>{bill.patient.phone}</TableCell>
                  <TableCell className={amount}>{formatPaise(-bill.balancePaise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  );
}
