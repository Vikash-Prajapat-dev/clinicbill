"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Service } from "@prisma/client";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { callApi, useErrorText } from "@/lib/api-client";
import { paiseToRupeeString, rupeesToPaise } from "@/lib/money";

type Props = { service?: Service; categories: string[]; onClose: () => void };

export function ServiceForm({ service, categories, onClose }: Props) {
  const t = useTranslations("rateList");
  const common = useTranslations("common");
  const router = useRouter();
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ratePaise = rupeesToPaise(String(form.get("rate")));
    if (ratePaise === null) return setError(t("badRate"));

    const data = {
      nameEn: form.get("nameEn"),
      nameHi: form.get("nameHi"),
      category: form.get("category"),
      ratePaise,
      gstApplicable: form.get("gst") === "on",
    };
    setPending(true);
    const result = service
      ? await callApi("/api/services", "PATCH", { id: service.id, ...data })
      : await callApi("/api/services", "POST", data);
    setPending(false);
    if (!result.ok) return setError(errorText(result.error));
    router.refresh();
    onClose();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(service ? "editService" : "addService")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Field label={t("nameEn")} name="nameEn" required maxLength={120} defaultValue={service?.nameEn} />
          <Field label={t("nameHi")} name="nameHi" required maxLength={120} lang="hi" defaultValue={service?.nameHi} />
          <Field label={t("category")} name="category" required maxLength={60} list="categories" defaultValue={service?.category} />
          <datalist id="categories">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <Field label={t("rate")} name="rate" required inputMode="decimal" defaultValue={service ? paiseToRupeeString(service.ratePaise) : ""} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="gst" defaultChecked={service?.gstApplicable} />
            {t("gst")}
          </label>
          {error && (
            <p role="alert" className="text-destructive text-sm sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {common("save")}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {common("cancel")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
