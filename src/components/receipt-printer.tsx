"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

const PAPERS = ["a4", "a5", "thermal"] as const;
type Paper = (typeof PAPERS)[number];

// Thermal drivers set their own roll length, so only the margin is fixed there.
const PAGE_RULES: Record<Paper, string> = {
  a4: "@page { size: A4; margin: 12mm; }",
  a5: "@page { size: A5; margin: 8mm; }",
  thermal: "@page { size: auto; margin: 2mm; }",
};

const STORAGE_KEY = "receiptPaper";

export function ReceiptPrinter({ autoPrint, children }: { autoPrint: boolean; children: React.ReactNode }) {
  const t = useTranslations("receipt");
  const common = useTranslations("common");
  const [paper, setPaper] = useState<Paper | null>(null);
  const printed = useRef(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    setPaper(PAPERS.find((p) => p === saved) ?? "a4");
  }, []);

  // Waits for the remembered paper size, and prints once. A reload must not print again.
  useEffect(() => {
    if (!autoPrint || !paper || printed.current) return;
    printed.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    window.print();
  }, [autoPrint, paper]);

  const choose = (next: Paper) => {
    window.localStorage.setItem(STORAGE_KEY, next);
    setPaper(next);
  };

  return (
    <div className="space-y-4">
      <style>{PAGE_RULES[paper ?? "a4"]}</style>
      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        <span className="text-muted-foreground text-sm">{t("paper")}</span>
        {PAPERS.map((p) => (
          <Button key={p} size="sm" variant={paper === p ? "default" : "outline"} onClick={() => choose(p)}>
            {t(p)}
          </Button>
        ))}
        <Button onClick={() => window.print()}>{common("print")}</Button>
      </div>
      <div className="receipt mx-auto" data-paper={paper ?? "a4"}>
        {children}
      </div>
    </div>
  );
}
