import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const t = await getTranslations("dashboard");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("welcome", { name: user.name })}</h1>
      {user.role === "DOCTOR" && <p className="text-muted-foreground">{t("doctor")}</p>}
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
