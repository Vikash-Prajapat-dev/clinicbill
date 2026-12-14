"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { formatPaise } from "@/lib/money";

export type PickerService = { id: string; nameEn: string; nameHi: string; category: string; ratePaise: number };

/** Type part of a name or category, then press Enter or click. */
export function ServicePicker({ services, onPick }: { services: PickerService[]; onPick: (id: string) => void }) {
  const t = useTranslations("billing");
  const hindi = useLocale() === "hi";
  const [query, setQuery] = useState("");

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? services
        .filter((s) => [s.nameEn, s.nameHi, s.category].some((v) => v.toLowerCase().includes(needle)))
        .slice(0, 8)
    : [];

  function pick(id: string) {
    onPick(id);
    setQuery("");
  }

  return (
    <div className="space-y-1">
      <Input
        aria-label={t("addService")}
        placeholder={t("addService")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) pick(matches[0].id);
        }}
      />
      {needle && (
        <ul className="divide-y rounded-md border text-sm">
          {matches.map((s) => (
            <li key={s.id}>
              <button type="button" className="hover:bg-muted flex w-full gap-2 p-2 text-left" onClick={() => pick(s.id)}>
                <span className="mr-auto">{hindi ? s.nameHi : s.nameEn}</span>
                <span className="tabular-nums">{formatPaise(s.ratePaise)}</span>
              </button>
            </li>
          ))}
          {matches.length === 0 && <li className="text-muted-foreground p-2">{t("noService")}</li>}
        </ul>
      )}
    </div>
  );
}
