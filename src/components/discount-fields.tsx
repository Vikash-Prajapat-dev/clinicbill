"use client";

import { useTranslations } from "next-intl";
import { Field, SelectField } from "@/components/field";
import type { Discount } from "@/lib/billing";
import { rupeesToPaise } from "@/lib/money";

/** Blank means no discount; null means what was typed is not a usable amount. */
export function readDiscount(type: Discount["type"], text: string): Discount | undefined | null {
  if (text.trim() === "") return undefined;
  // "12.5" percent is 1250 basis points: the same two-decimal reading as rupees to paise.
  const value = rupeesToPaise(text);
  if (value === null || (type === "percent" && value > 10_000)) return null;
  return type === "percent" ? { type, basisPoints: value } : { type, paise: value };
}

type DiscountProps = {
  type: Discount["type"];
  text: string;
  onType: (type: Discount["type"]) => void;
  onText: (text: string) => void;
};

export function DiscountFields({ type, text, onType, onText }: DiscountProps) {
  const t = useTranslations("billing");
  return (
    <>
      <SelectField label={t("discountType")} value={type} onChange={(e) => onType(e.target.value as Discount["type"])}>
        <option value="amount">{t("discountRupees")}</option>
        <option value="percent">{t("discountPercent")}</option>
      </SelectField>
      <Field label={t("discount")} inputMode="decimal" value={text} onChange={(e) => onText(e.target.value)} />
    </>
  );
}

type OverrideProps = {
  limit: number;
  phone: string;
  password: string;
  onPhone: (phone: string) => void;
  onPassword: (password: string) => void;
};

/** An admin's sign-in, to approve a discount above the clerk's limit. */
export function OverrideFields({ limit, phone, password, onPhone, onPassword }: OverrideProps) {
  const t = useTranslations("billing");
  return (
    <fieldset className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
      <legend className="px-1 text-sm font-medium">{t("override", { limit })}</legend>
      <Field
        label={t("adminPhone")}
        inputMode="numeric"
        autoComplete="off"
        value={phone}
        onChange={(e) => onPhone(e.target.value)}
      />
      <Field
        label={t("adminPassword")}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => onPassword(e.target.value)}
      />
    </fieldset>
  );
}
