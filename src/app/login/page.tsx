import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/language-toggle";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/current-user";
import { DEMO_PASSWORD, DEMO_USERS, isDemo } from "@/lib/demo";
import { DemoLogins, LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  const t = await getTranslations("login");

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-primary text-lg font-bold">
          ClinicBill
        </Link>
        <LanguageToggle />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-primary text-2xl">{t("title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {isDemo() && <DemoLogins accounts={DEMO_USERS} password={DEMO_PASSWORD} />}
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
