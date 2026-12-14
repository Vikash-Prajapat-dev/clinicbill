"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";

export function PasswordForm() {
  const t = useTranslations("account");
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const result = await callApi("/api/account/password", "POST", body);
    if (!result.ok) return setError(errorText(result.error));
    // The old session is now invalid.
    window.location.assign("/login");
  }

  return (
    <form onSubmit={submit} className="max-w-sm space-y-3">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Field label={t("currentPassword")} name="currentPassword" type="password" autoComplete="current-password" required />
      <Field label={t("newPassword")} name="newPassword" type="password" autoComplete="new-password" required minLength={8} />
      <p className="text-muted-foreground text-sm">{t("note")}</p>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <Button type="submit">{t("change")}</Button>
    </form>
  );
}
