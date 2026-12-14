"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/** Shown when a page fails to load. The details are in the server log, not on screen. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("problem");

  return (
    <main className="mx-auto max-w-md space-y-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{t("broke")}</h1>
      <p className="text-muted-foreground">{t("brokeText")}</p>
      <Button onClick={reset}>{t("again")}</Button>
    </main>
  );
}
