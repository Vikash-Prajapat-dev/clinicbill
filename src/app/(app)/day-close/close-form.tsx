"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export function CloseForm({ date, expectedPaise }: { date: string; expectedPaise: number }) {
  const t = useTranslations("dayClose");
  const common = useTranslations("common");
  const router = useRouter();
  const errorText = useErrorText();
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const countedPaise = rupeesToPaise(counted);
  const difference = countedPaise === null ? null : countedPaise - expectedPaise;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (countedPaise === null) return setError(t("badAmount"));
    if (difference !== 0 && !note.trim()) return setError(t("needNote"));
    setError(null);
    // A closed day cannot be opened again, so ask once more.
    if (!confirming) return setConfirming(true);

    setPending(true);
    const result = await callApi("/api/day-close", "POST", {
      date,
      expectedCashPaise: expectedPaise,
      countedCashPaise: countedPaise,
      note: note.trim() || undefined,
    });
    setPending(false);
    setConfirming(false);
    if (!result.ok) setError(errorText(result.error));
    // Also after EXPECTED_CHANGED or ALREADY_CLOSED: show what is true now.
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border p-4">
      <p className="text-lg font-medium">{t("expectedIs", { amount: formatPaise(expectedPaise) })}</p>
      <p className="text-muted-foreground text-sm">{t("expectedNote")}</p>
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <Field
          label={t("countedLabel")}
          name="counted"
          inputMode="decimal"
          required
          value={counted}
          onChange={(event) => {
            setCounted(event.target.value);
            setConfirming(false);
          }}
        />
        <div className="sm:col-span-2">
          <Field
            label={t("note")}
            name="note"
            maxLength={300}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setConfirming(false);
            }}
          />
        </div>
      </div>
      {difference !== null && (
        <p className={difference === 0 ? "" : "text-destructive font-medium"}>
          {t("difference", { amount: formatPaise(difference) })}
        </p>
      )}
      {confirming && <p className="font-medium">{t("confirmText")}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {confirming ? t("confirm") : t("close")}
        </Button>
        {confirming && (
          <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
            {common("cancel")}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
