"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";

/** Takes the whole balance. A part payment is taken on the bill's own page. */
export function CollectButton({ billId, billNo, balancePaise }: { billId: string; billNo: string; balancePaise: number }) {
  const t = useTranslations("dues");
  const modes = useTranslations("modes");
  const router = useRouter();
  const errorText = useErrorText();
  const [mode, setMode] = useState("CASH");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function collect() {
    setPending(true);
    const result = await callApi(`/api/bills/${billId}/payments`, "POST", { mode, amountPaise: balancePaise });
    if (!result.ok) {
      setPending(false);
      setError(errorText(result.error));
    }
    // On success the button stays disabled until the refreshed list drops the row.
    router.refresh();
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <select
          aria-label={t("modeFor", { billNo })}
          className="border-input bg-background h-8 rounded-md border px-2 text-sm"
          value={mode}
          onChange={(event) => setMode(event.target.value)}
        >
          {(["CASH", "UPI", "CARD", "INSURANCE"] as const).map((m) => (
            <option key={m} value={m}>
              {modes(m)}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={pending} onClick={collect}>
          {t("collect", { amount: formatPaise(balancePaise) })}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
