import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { istDate, istDayRange } from "@/lib/billing";
import { db } from "@/lib/db";

/** A doctor's own consultations on live bills since `from`. No money, no patient details. */
async function consultationsSince(doctorId: string, from: Date) {
  const result = await db.billItem.aggregate({
    _sum: { qty: true },
    where: {
      category: "Consultation",
      bill: { doctorId, status: "ACTIVE", kind: { not: "IPD_INTERIM" }, createdAt: { gte: from } },
    },
  });
  return result._sum.qty ?? 0;
}

export default async function DashboardPage() {
  const user = await requirePageUser();
  const t = await getTranslations("dashboard");

  let counts: { today: number; month: number } | null = null;
  if (user.role === "DOCTOR") {
    const today = istDate(new Date());
    const [todayCount, monthCount] = await Promise.all([
      consultationsSince(user.id, istDayRange(today)!.start),
      consultationsSince(user.id, istDayRange(`${today.slice(0, 7)}-01`)!.start),
    ]);
    counts = { today: todayCount, month: monthCount };
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("welcome", { name: user.name })}</h1>
      {counts && (
        <section className="space-y-2">
          <h2 className="font-medium">{t("consultations")}</h2>
          <dl className="grid max-w-sm grid-cols-2 gap-3">
            {(["today", "month"] as const).map((period) => (
              <div key={period} className="rounded-md border p-3">
                <dt className="text-muted-foreground text-sm">{t(period)}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{counts[period]}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <div className="flex gap-2">
        {can(user.role, "bills:create") && (
          <Button size="lg" asChild>
            <Link href="/bills/new">{t("newBill")}</Link>
          </Button>
        )}
        {can(user.role, "bills:read") && (
          <Button size="lg" variant="outline" asChild>
            <Link href="/bills">{t("bills")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
