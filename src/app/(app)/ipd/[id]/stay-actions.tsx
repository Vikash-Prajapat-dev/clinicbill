"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DiscountFields, OverrideFields, readDiscount } from "@/components/discount-fields";
import { Field, SelectField } from "@/components/field";
import { ServicePicker, type PickerService } from "@/components/service-picker";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";
import { checkDiscount, computeBill, MAX_QTY, type Discount } from "@/lib/billing";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { amountInWords } from "@/lib/money-words";

const MODES = ["CASH", "UPI", "CARD", "INSURANCE"] as const;

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-destructive text-sm">
      {text}
    </p>
  );
}

function ModeSelect({ label }: { label: string }) {
  const modes = useTranslations("modes");
  return (
    <SelectField label={label} name="mode" defaultValue="CASH">
      {MODES.map((m) => (
        <option key={m} value={m}>
          {modes(m)}
        </option>
      ))}
    </SelectField>
  );
}

export function RemoveCharge({ admissionId, chargeId }: { admissionId: string; chargeId: string }) {
  const t = useTranslations("billing");
  const router = useRouter();
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    const result = await callApi(`/api/admissions/${admissionId}/charges`, "PATCH", { chargeId });
    if (!result.ok) return setError(errorText(result.error));
    router.refresh();
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={remove}>
        {t("remove")}
      </Button>
      <ErrorLine text={error} />
    </>
  );
}

export function AddCharge({ admissionId, services }: { admissionId: string; services: PickerService[] }) {
  const t = useTranslations("billing");
  const router = useRouter();
  const errorText = useErrorText();
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function add(serviceId: string) {
    if (pending) return;
    setPending(true);
    const result = await callApi(`/api/admissions/${admissionId}/charges`, "POST", { serviceId, qty });
    setPending(false);
    setError(result.ok ? null : errorText(result.error));
    if (result.ok) {
      setQty(1);
      router.refresh();
    }
  }

  return (
    <div className="grid items-start gap-3 sm:grid-cols-[6rem_1fr]">
      <Field
        label={t("qty")}
        type="number"
        min={1}
        max={MAX_QTY}
        value={qty}
        onChange={(e) => setQty(Math.min(Math.max(Math.trunc(Number(e.target.value)) || 1, 1), MAX_QTY))}
      />
      <div className="space-y-1 sm:pt-[1.375rem]">
        <ServicePicker services={services} onPick={add} />
        <ErrorLine text={error} />
      </div>
    </div>
  );
}

export function AdvanceForm({ admissionId }: { admissionId: string }) {
  const t = useTranslations("ipd");
  const actions = useTranslations("actions");
  const router = useRouter();
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function take(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amountPaise = rupeesToPaise(String(form.get("amount")));
    if (!amountPaise) return setError(actions("badAmount"));
    setPending(true);
    const result = await callApi<{ paymentId: string }>(`/api/admissions/${admissionId}/advances`, "POST", {
      mode: form.get("mode"),
      amountPaise,
      ref: String(form.get("ref")).trim() || undefined,
    });
    if (!result.ok) {
      setPending(false);
      return setError(errorText(result.error));
    }
    router.push(`/slips/${result.data.paymentId}?print=1`);
  }

  return (
    <form onSubmit={take} className="space-y-2 rounded-md border p-3">
      <h2 className="font-medium">{t("takeAdvance")}</h2>
      <div className="grid items-end gap-3 sm:grid-cols-4">
        <Field label={actions("amount")} name="amount" inputMode="decimal" required />
        <ModeSelect label={actions("mode")} />
        <Field label={actions("reference")} name="ref" maxLength={60} />
        <Button type="submit" disabled={pending}>
          {t("takeAdvance")}
        </Button>
      </div>
      <ErrorLine text={error} />
    </form>
  );
}

export function InterimButton({ admissionId }: { admissionId: string }) {
  const t = useTranslations("ipd");
  const router = useRouter();
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function make() {
    setPending(true);
    const result = await callApi<{ bill: { id: string } }>(`/api/admissions/${admissionId}/interim`, "POST", {});
    if (!result.ok) {
      setPending(false);
      return setError(errorText(result.error));
    }
    router.push(`/bills/${result.data.bill.id}?print=1`);
  }

  return (
    <div>
      <Button variant="outline" disabled={pending} onClick={make}>
        {t("interim")}
      </Button>
      <ErrorLine text={error} />
    </div>
  );
}

type DischargeProps = {
  admissionId: string;
  subtotalPaise: number;
  /** Money already held for this stay. */
  heldPaise: number;
  limits: { CLERK: number; ADMIN: number };
  role: "ADMIN" | "CLERK";
  /** True when a cancelled final bill is being issued again. */
  again: boolean;
};

export function DischargeForm({ admissionId, subtotalPaise, heldPaise, limits, role, again }: DischargeProps) {
  const t = useTranslations("ipd");
  const billing = useTranslations("billing");
  const actions = useTranslations("actions");
  const locale = useLocale() === "hi" ? "hi" : "en";
  const router = useRouter();
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [discountType, setDiscountType] = useState<Discount["type"]>("amount");
  const [discountText, setDiscountText] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const title = again ? t("finalAgain") : t("discharge");
  if (!open) {
    return <Button onClick={() => setOpen(true)}>{title}</Button>;
  }

  const discount = readDiscount(discountType, discountText);
  let totals: { discountPaise: number; totalPaise: number } | null = null;
  if (discount !== null) {
    try {
      totals = computeBill([{ ratePaise: subtotalPaise, qty: 1 }], discount);
    } catch {
      totals = null;
    }
  }
  const decision = totals ? checkDiscount(role, subtotalPaise, totals.discountPaise, limits) : "OK";
  let problem: string | null = totals ? null : billing("badDiscount");
  if (decision === "TOO_HIGH") problem = billing("tooHigh", { limit: limits.ADMIN });

  const total = totals?.totalPaise ?? 0;
  const due = Math.max(total - heldPaise, 0);
  const refund = Math.max(heldPaise - total, 0);
  const ready = !problem && (decision !== "NEEDS_OVERRIDE" || (adminPhone !== "" && adminPassword !== ""));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const typed = String(form.get("amount") ?? "").trim();
    const amountPaise = typed === "" ? 0 : rupeesToPaise(typed);
    if (amountPaise === null || amountPaise > due) return setError(billing("badReceived"));

    setPending(true);
    setError(null);
    const result = await callApi<{ bill: { id: string } }>(`/api/admissions/${admissionId}/discharge`, "POST", {
      discount: discount ?? undefined,
      override: decision === "NEEDS_OVERRIDE" ? { phone: adminPhone, password: adminPassword } : undefined,
      payment:
        amountPaise > 0
          ? { mode: form.get("mode"), amountPaise, ref: String(form.get("ref")).trim() || undefined }
          : undefined,
      expectedTotalPaise: total,
    });
    if (!result.ok) {
      setPending(false);
      if (result.error.code === "TOTAL_CHANGED") router.refresh();
      return setError(errorText(result.error));
    }
    router.push(`/bills/${result.data.bill.id}?print=1`);
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3 rounded-md border p-3">
      <h2 className="font-medium">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <DiscountFields type={discountType} text={discountText} onType={setDiscountType} onText={setDiscountText} />
      </div>
      {decision === "NEEDS_OVERRIDE" && (
        <OverrideFields
          limit={limits.CLERK}
          phone={adminPhone}
          password={adminPassword}
          onPhone={setAdminPhone}
          onPassword={setAdminPassword}
        />
      )}

      <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-right tabular-nums">
        <dt>{billing("total")}</dt>
        <dd className="font-semibold">{formatPaise(total)}</dd>
        <dt>{t("held")}</dt>
        <dd>{formatPaise(heldPaise)}</dd>
        <dt className="font-semibold">{refund > 0 ? t("toRefund") : billing("balance")}</dt>
        <dd className="font-semibold">{formatPaise(refund > 0 ? refund : due)}</dd>
      </dl>
      <p className="text-muted-foreground text-right text-sm">{amountInWords(total, locale)}</p>

      {due > 0 && (
        <div className="grid items-end gap-3 sm:grid-cols-3">
          <Field label={t("receivedNow")} name="amount" inputMode="decimal" />
          <ModeSelect label={actions("mode")} />
          <Field label={actions("reference")} name="ref" maxLength={60} />
        </div>
      )}
      {refund > 0 && <p className="text-sm">{t("refundNote")}</p>}

      <ErrorLine text={problem ?? error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={!ready || pending}>
          {t("confirmDischarge")}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          {t("notYet")}
        </Button>
      </div>
    </form>
  );
}
