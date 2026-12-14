"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";

export function LanguageToggle() {
  const locale = useLocale();
  const router = useRouter();

  function toggle() {
    const next = locale === "en" ? "hi" : "en";
    document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={toggle}>
      {locale === "en" ? "हिन्दी" : "English"}
    </Button>
  );
}
