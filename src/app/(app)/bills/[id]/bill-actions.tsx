"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Field, SelectField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";
import { formatPaise, paiseToRupeeString, rupeesToPaise } from "@/lib/money";

type Props = {
  billId: string;
  /** Negative when more is held than the bill: that much is owed back. */
  balancePaise: number;
  paidPaise: number;
  canCollect: boolean;
  canCancel: boolean;
  canRefund: boolean;
  /** A final IPD bill: cancelling it leaves the money on the admission. */
  keepsMoneyOnCancel: boolean;
};

export function BillActions(props: Props) {
  const { billId, balancePaise, paidPaise, canCollect, canCancel, canRefund, keepsMoneyOnCancel } = props;
  const t = useTranslations("actions");
  const modes = useTranslations("modes");
  const common = useTranslations("common");
  const router = useRouter();
  const errorText = useErrorText();
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function send(url: string, body: unknown) {
    setPending(true);
    const result = await callApi(url, "POST", body);
    setPending(false);
    setError(result.ok ? null : errorText(result.error));
    if (result.ok) router.refresh();
    return result.ok;
  }

  async function collect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amountPaise = rupeesToPaise(String(form.get("amount")));
    if (!amountPaise) return setError(t("badAmount"));
    await send(`/api/bills/${billId}/payments`, {
      mode: form.get("mode"),
      amountPaise,
      ref: String(form.get("ref")).trim() || undefined,
    });
  }

  async function refund(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    const result = await callApi<{ paymentId: string }>(`/api/bills/${billId}/refunds`, "POST", {
      mode: form.get("mode"),
      ref: String(form.get("ref")).trim() || undefined,
    });
    if (!result.ok) {
      setPending(false);
      return setError(errorText(result.error));
    }
    router.push(`/slips/${result.data.paymentId}?print=1`);
  }

  async function cancel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    if (await send(`/api/bills/${billId}/cancel`, { reason })) setCancelling(false);
  }

  return (
    <div className="space-y-4 print:hidden">
      {canCollect && balancePaise > 0 && (
        <form key={balancePaise} onSubmit={collect} className="grid items-end gap-3 rounded-md border p-3 sm:grid-cols-4">
          <Field
            label={t("amount")}
            name="amount"
            inputMode="decimal"
            required
            defaultValue={paiseToRupeeString(balancePaise)}
          />
          <SelectField label={t("mode")} name="mode" defaultValue="CASH">
            {(["CASH", "UPI", "CARD", "INSURANCE"] as const).map((m) => (
              <option key={m} value={m}>
                {modes(m)}
              </option>
            ))}
          </SelectField>
          <Field label={t("reference")} name="ref" maxLength={60} />
          <Button type="submit" disabled={pending}>
            {t("collect")}
          </Button>
        </form>
      )}

      {canRefund && balancePaise < 0 && (
        <form onSubmit={refund} className="grid items-end gap-3 rounded-md border p-3 sm:grid-cols-4">
          <p className="self-center font-medium">{t("refundDue", { amount: formatPaise(-balancePaise) })}</p>
          <SelectField label={t("mode")} name="mode" defaultValue="CASH">
            {(["CASH", "UPI", "CARD", "INSURANCE"] as const).map((m) => (
              <option key={m} value={m}>
                {modes(m)}
              </option>
            ))}
          </SelectField>
          <Field label={t("reference")} name="ref" maxLength={60} />
          <Button type="submit" disabled={pending}>
            {t("refund")}
          </Button>
        </form>
      )}

      {canCancel && !cancelling && (
        <Button variant="outline" className="text-destructive" onClick={() => setCancelling(true)}>
          {t("cancelBill")}
        </Button>
      )}
      {canCancel && cancelling && (
        <form onSubmit={cancel} className="space-y-3 rounded-md border p-3">
          <Field label={t("reason")} name="reason" required minLength={3} maxLength={300} autoFocus />
          {paidPaise > 0 && (
            <p className="text-sm font-medium">
              {t(keepsMoneyOnCancel ? "keepMoney" : "returnMoney", { amount: formatPaise(paidPaise) })}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {t("confirmCancel")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setCancelling(false)}>
              {common("cancel")}
            </Button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
