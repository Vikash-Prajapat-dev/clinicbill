"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Hospital } from "@prisma/client";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";
import type { DiscountLimits } from "@/lib/validation/settings";

export function SettingsForm({ hospital, limits }: { hospital: Hospital | null; limits: DiscountLimits }) {
  const t = useTranslations("settings");
  const common = useTranslations("common");
  const router = useRouter();
  const errorText = useErrorText();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { clerkLimit, adminLimit, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    const result = await callApi("/api/settings", "PATCH", {
      ...fields,
      discountLimitPercent: { CLERK: Number(clerkLimit), ADMIN: Number(adminLimit) },
    });
    setMessage(result.ok ? { ok: true, text: common("saved") } : { ok: false, text: errorText(result.error) });
    if (result.ok) router.refresh();
  }

  const percent = { type: "number", min: 0, max: 100, step: 1, required: true } as const;

  return (
    <form onSubmit={submit} className="max-w-xl space-y-3">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Field label={t("name")} name="name" required maxLength={120} defaultValue={hospital?.name} />
      <Field label={t("address")} name="address" required maxLength={300} defaultValue={hospital?.address} />
      <Field label={t("phone")} name="phone" required maxLength={40} defaultValue={hospital?.phone} />
      <Field label={t("registrationNo")} name="registrationNo" required maxLength={60} defaultValue={hospital?.registrationNo} />
      <Field label={t("gstin")} name="gstin" maxLength={15} defaultValue={hospital?.gstin ?? ""} />
      <Field label={t("logoUrl")} name="logoUrl" type="url" defaultValue={hospital?.logoUrl ?? ""} />
      <Field label={t("billFooter")} name="billFooter" maxLength={500} defaultValue={hospital?.billFooter} />
      <h2 className="pt-2 text-lg font-medium">{t("discounts")}</h2>
      <Field label={t("clerkLimit")} name="clerkLimit" {...percent} defaultValue={limits.CLERK} />
      <Field label={t("adminLimit")} name="adminLimit" {...percent} defaultValue={limits.ADMIN} />
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-primary" : "text-destructive"}>
          {message.text}
        </p>
      )}
      <Button type="submit">{common("save")}</Button>
    </form>
  );
}
