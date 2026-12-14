import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";

const LIMIT = 100;

export default async function AdmissionsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requirePageUser("ipd:read");
  const [{ show }, t, format, locale] = await Promise.all([searchParams, getTranslations("ipd"), getFormatter(), getLocale()]);
  const discharged = show === "discharged";

  const admissions = await db.admission.findMany({
    where: { status: discharged ? "DISCHARGED" : "ADMITTED" },
    include: { patient: { select: { name: true, uhid: true, phone: true } } },
    orderBy: discharged ? { dischargedAt: "desc" } : { admittedAt: "desc" },
    take: LIMIT,
  });
  const when = (date: Date) => format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">{discharged ? t("dischargedTitle") : t("title")}</h1>
        <Button variant="outline" asChild>
          <Link href={discharged ? "/ipd" : "/ipd?show=discharged"}>{discharged ? t("title") : t("dischargedTitle")}</Link>
        </Button>
        {can(user.role, "ipd:manage") && (
          <Button asChild>
            <Link href="/ipd/new">{t("admit")}</Link>
          </Button>
        )}
      </div>

      {admissions.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("patient")}</TableHead>
              <TableHead>{t("bed")}</TableHead>
              <TableHead>{t("ward")}</TableHead>
              <TableHead>{t("admitted")}</TableHead>
              {discharged && <TableHead>{t("discharged")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {admissions.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link href={`/ipd/${a.id}`} className="text-primary underline underline-offset-4">
                    {a.patient.name}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    {a.patient.uhid} · {a.patient.phone}
                  </span>
                </TableCell>
                <TableCell>{a.bedLabel}</TableCell>
                <TableCell>{(locale === "hi" && a.wardTypeHi) || a.wardType}</TableCell>
                <TableCell>{when(a.admittedAt)}</TableCell>
                {discharged && <TableCell>{a.dischargedAt && when(a.dischargedAt)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
