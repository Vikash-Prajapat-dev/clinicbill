"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { loginAction } from "./actions";

type Account = { name: string; phone: string; role: string };

/** On the public demo only: the passwords are not secret, so one click signs in. */
export function DemoLogins({ accounts, password }: { accounts: readonly Account[]; password: string }) {
  const t = useTranslations("demo");
  const roles = useTranslations("roles");
  const errors = useTranslations("errors");
  const [error, action, pending] = useActionState(loginAction, null);

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("signInAs")}</p>
      <div className="grid grid-cols-2 gap-2">
        {accounts.map((account) => (
          <form key={account.phone} action={action}>
            <input type="hidden" name="phone" value={account.phone} />
            <input type="hidden" name="password" value={password} />
            <Button type="submit" variant="outline" className="h-auto w-full flex-col py-2" disabled={pending}>
              <span>{roles(account.role)}</span>
              <span className="text-muted-foreground text-xs">{account.name}</span>
            </Button>
          </form>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {errors(error)}
        </p>
      )}
    </div>
  );
}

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
