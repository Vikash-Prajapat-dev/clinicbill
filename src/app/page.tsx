import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/language-toggle";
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
        <CardContent className="flex justify-between">
          <Button asChild>
            <Link href="/login">{t("signIn")}</Link>
          </Button>
          <LanguageToggle />
        </CardContent>
      </Card>
    </main>
  );
}
