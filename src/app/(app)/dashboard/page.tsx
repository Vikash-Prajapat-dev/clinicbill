import { getTranslations } from "next-intl/server";
import { requirePageUser } from "@/lib/auth/page-guard";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const t = await getTranslations("dashboard");

  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">{t("welcome", { name: user.name })}</h1>
      <p className="text-muted-foreground">{t(user.role === "DOCTOR" ? "doctor" : "comingSoon")}</p>
    </div>
  );
}
