import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Field, SelectField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { readRange } from "@/lib/reports";

const PAGE_SIZE = 100;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PAGES_FOR: Record<string, string> = { Bill: "/bills", Admission: "/ipd" };

type Params = { from?: string; to?: string; action?: string; page?: string };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requirePageUser("audit:read");
  const [params, t, format] = await Promise.all([searchParams, getTranslations("audit"), getFormatter()]);

  const weekAgo = readRange(undefined, undefined, new Date(Date.now() - WEEK_MS)).from;
  const { from, to, start, end } = readRange(params.from || weekAgo, params.to);
  const action = String(params.action ?? "").slice(0, 40);
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);

  const [rows, actions] = await Promise.all([
    db.auditLog.findMany({
      where: { at: { gte: start, lt: end }, action: action || undefined },
      include: { actor: { select: { name: true } } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    db.auditLog.groupBy({ by: ["action"], orderBy: { action: "asc" } }),
  ]);
  const label = (code: string) => (t.has(`actions.${code}`) ? t(`actions.${code}`) : code);
  const record = (entity: string) => (t.has(`entities.${entity}`) ? t(`entities.${entity}`) : entity);
  const pageLink =(to_: number) => `/audit?${new URLSearchParams({ from, to, action, page: String(to_) })}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <form className="grid items-end gap-3 sm:grid-cols-4">
        <Field label={t("from")} name="from" type="date" defaultValue={from} />
        <Field label={t("to")} name="to" type="date" defaultValue={to} />
        <SelectField label={t("action")} name="action" defaultValue={action}>
          <option value="">{t("all")}</option>
          {actions.map((row) => (
            <option key={row.action} value={row.action}>
              {label(row.action)}
            </option>
          ))}
        </SelectField>
        <Button type="submit">{t("show")}</Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("at")}</TableHead>
              <TableHead>{t("who")}</TableHead>
              <TableHead>{t("action")}</TableHead>
              <TableHead>{t("record")}</TableHead>
              <TableHead>{t("details")}</TableHead>
              <TableHead>{t("ip")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, PAGE_SIZE).map((row) => (
              <TableRow key={row.id}>
                <TableCell>{format.dateTime(row.at, { dateStyle: "medium", timeStyle: "medium" })}</TableCell>
                <TableCell>{row.actor?.name ?? t("system")}</TableCell>
                <TableCell>{label(row.action)}</TableCell>
                <TableCell>
                  {PAGES_FOR[row.entity] ? (
                    <Link href={`${PAGES_FOR[row.entity]}/${row.entityId}`} className="text-primary underline underline-offset-4">
                      {record(row.entity)}
                    </Link>
                  ) : (
                    record(row.entity)
                  )}
                </TableCell>
                <TableCell className="max-w-xs font-mono text-xs break-all whitespace-normal">
                  {JSON.stringify(row.meta) === "{}" ? "" : JSON.stringify(row.meta)}
                </TableCell>
                <TableCell>{row.ip}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex gap-3">
        {page > 1 && (
          <Button variant="outline" asChild>
            <Link href={pageLink(page - 1)}>{t("newer")}</Link>
          </Button>
        )}
        {rows.length > PAGE_SIZE && (
          <Button variant="outline" asChild>
            <Link href={pageLink(page + 1)}>{t("older")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
