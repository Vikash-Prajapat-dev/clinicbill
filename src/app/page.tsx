import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Placeholder until the landing page is built in Phase 6. */
export default async function HomePage() {
  const t = await getTranslations("home");

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-primary text-2xl">ClinicBill</CardTitle>
          <CardDescription>{t("tagline")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>{t("status")}</p>
          <Button asChild>
            <a href="/api/health">{t("healthCheck")}</a>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
