"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { loginAction } from "./actions";

export function LoginForm() {
  const t = useTranslations("login");
  const errors = useTranslations("errors");
  const [error, action, pending] = useActionState(loginAction, null);
  // Controlled, so a failed attempt does not wipe the number.
  const [phone, setPhone] = useState("");

  return (
    <form action={action} className="space-y-4">
      <Field label={t("phone")} name="phone" type="tel" inputMode="numeric" autoComplete="username" required value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Field label={t("password")} name="password" type="password" autoComplete="current-password" required />
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {errors(error)}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}
