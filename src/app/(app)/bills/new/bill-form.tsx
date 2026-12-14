"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Field, SelectField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { callApi, useErrorText } from "@/lib/api-client";
import { checkDiscount, computeBill, MAX_QTY, type Discount } from "@/lib/billing";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { amountInWords } from "@/lib/money-words";
import { PatientPicker, type PatientSummary } from "./patient-picker";

type Service = { id: string; nameEn: string; nameHi: string; category: string; ratePaise: number };

type Props = {
  services: Service[];
  doctors: { id: string; name: string }[];
  limits: { CLERK: number; ADMIN: number };
  role: "ADMIN" | "CLERK";
};

const MODES = ["CASH", "UPI", "CARD", "INSURANCE", "CREDIT"] as const;

/** Blank means no discount; null means what was typed is not a usable amount. */
function readDiscount(type: Discount["type"], text: string): Discount | undefined | null {
  if (text.trim() === "") return undefined;
  // "12.5" percent is 1250 basis points: the same two-decimal reading as rupees to paise.
  const value = rupeesToPaise(text);
  if (value === null || (type === "percent" && value > 10_000)) return null;
  return type === "percent" ? { type, basisPoints: value } : { type, paise: value };
}

export function BillForm({ services, doctors, limits, role }: Props) {
  const t = useTranslations("billing");
  const modes = useTranslations("modes");
  const locale = useLocale() === "hi" ? "hi" : "en";
  const router = useRouter();
  const errorText = useErrorText();

  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<{ serviceId: string; qty: number }[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [discountType, setDiscountType] = useState<Discount["type"]>("amount");
  const [discountText, setDiscountText] = useState("");
  const [mode, setMode] = useState<(typeof MODES)[number]>("CASH");
  const [receivedText, setReceivedText] = useState("");
  const [reference, setReference] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const byId = new Map(services.map((s) => [s.id, s]));
  // A service deactivated while the bill is open drops out here.
  const lines = cart.flatMap(({ serviceId, qty }) => {
    const service = byId.get(serviceId);
    return service ? [{ ...service, qty }] : [];
  });
  const name = (s: Service) => (locale === "hi" ? s.nameHi : s.nameEn);

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? services
        .filter((s) => [s.nameEn, s.nameHi, s.category].some((v) => v.toLowerCase().includes(needle)))
        .slice(0, 8)
    : [];

  function addService(id: string) {
    setCart((current) =>
      current.some((line) => line.serviceId === id)
        ? current.map((line) => (line.serviceId === id ? { ...line, qty: Math.min(line.qty + 1, MAX_QTY) } : line))
        : [...current, { serviceId: id, qty: 1 }],
    );
    setQuery("");
  }

  const setQty = (id: string, qty: number) =>
    setCart((current) =>
      current.map((line) =>
        line.serviceId === id ? { ...line, qty: Math.min(Math.max(Math.trunc(qty) || 1, 1), MAX_QTY) } : line,
      ),
    );

  const discount = readDiscount(discountType, discountText);
  let totals: ReturnType<typeof computeBill> | null = null;
  let problem: string | null = discount === null ? t("badDiscount") : null;
  if (lines.length > 0 && discount !== null) {
    try {
      totals = computeBill(lines, discount);
    } catch {
      problem = t("badDiscount");
    }
  }

  const decision = totals ? checkDiscount(role, totals.subtotalPaise, totals.discountPaise, limits) : "OK";
  if (decision === "TOO_HIGH") problem = t("tooHigh", { limit: limits.ADMIN });

  const total = totals?.totalPaise ?? 0;
  // Blank means the whole amount is being paid.
  const received = mode === "CREDIT" ? 0 : receivedText.trim() === "" ? total : rupeesToPaise(receivedText);
  if (totals && (received === null || received > total)) problem = t("badReceived");

  async function save() {
    if (!patient || !totals || received === null) return;
    setPending(true);
    setError(null);
    const result = await callApi<{ bill: { id: string } }>("/api/bills", "POST", {
      patientId: patient.id,
      doctorId: doctorId || undefined,
      items: lines.map((line) => ({ serviceId: line.id, qty: line.qty })),
      discount: discount ?? undefined,
      override: decision === "NEEDS_OVERRIDE" ? { phone: adminPhone, password: adminPassword } : undefined,
      payments:
        mode === "CREDIT" || received === 0
          ? []
          : [{ mode, amountPaise: received, ref: reference.trim() || undefined }],
      expectedTotalPaise: total,
    });
    if (!result.ok) {
      setPending(false);
      if (result.error.code === "TOTAL_CHANGED" || result.error.code === "SERVICE_UNAVAILABLE") router.refresh();
      return setError(errorText(result.error));
    }
    // Stays disabled while the receipt loads, so a second click cannot bill twice.
    router.push(`/bills/${result.data.bill.id}?print=1`);
  }

  const ready =
    patient !== null &&
    totals !== null &&
    !problem &&
    (decision !== "NEEDS_OVERRIDE" || (adminPhone !== "" && adminPassword !== ""));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <PatientPicker selected={patient} onSelect={setPatient} />

      <div className="space-y-1">
        <Input
          aria-label={t("addService")}
          placeholder={t("addService")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0]) addService(matches[0].id);
          }}
        />
        {needle && (
          <ul className="divide-y rounded-md border text-sm">
            {matches.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="hover:bg-muted flex w-full gap-2 p-2 text-left"
                  onClick={() => addService(s.id)}
                >
                  <span className="mr-auto">{name(s)}</span>
                  <span className="tabular-nums">{formatPaise(s.ratePaise)}</span>
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="text-muted-foreground p-2">{t("noService")}</li>}
          </ul>
        )}
      </div>

      {lines.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("service")}</TableHead>
              <TableHead className="text-right">{t("rate")}</TableHead>
              <TableHead className="w-24">{t("qty")}</TableHead>
              <TableHead className="text-right">{t("amount")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell>{name(line)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPaise(line.ratePaise)}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={1}
                    max={MAX_QTY}
                    aria-label={`${t("qty")}: ${name(line)}`}
                    value={line.qty}
                    onChange={(e) => setQty(line.id, Number(e.target.value))}
                  />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatPaise(line.ratePaise * line.qty)}</TableCell>
                <TableCell>
                  <Button size="sm" variant="ghost" onClick={() => setCart(cart.filter((c) => c.serviceId !== line.id))}>
                    {t("remove")}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {doctors.length > 0 && (
          <SelectField label={t("doctor")} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">{t("noDoctor")}</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          label={t("discountType")}
          value={discountType}
          onChange={(e) => setDiscountType(e.target.value as Discount["type"])}
        >
          <option value="amount">{t("discountRupees")}</option>
          <option value="percent">{t("discountPercent")}</option>
        </SelectField>
        <Field
          label={t("discount")}
          inputMode="decimal"
          value={discountText}
          onChange={(e) => setDiscountText(e.target.value)}
        />
        <SelectField label={t("mode")} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
          {MODES.map((m) => (
            <option key={m} value={m}>
              {modes(m)}
            </option>
          ))}
        </SelectField>
        {mode !== "CREDIT" && (
          <Field
            label={t("received")}
            inputMode="decimal"
            placeholder={formatPaise(total)}
            value={receivedText}
            onChange={(e) => setReceivedText(e.target.value)}
          />
        )}
        {mode !== "CREDIT" && mode !== "CASH" && (
          <Field label={t("reference")} maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} />
        )}
      </div>

      {decision === "NEEDS_OVERRIDE" && (
        <fieldset className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-medium">{t("override", { limit: limits.CLERK })}</legend>
          <Field
            label={t("adminPhone")}
            inputMode="numeric"
            autoComplete="off"
            value={adminPhone}
            onChange={(e) => setAdminPhone(e.target.value)}
          />
          <Field
            label={t("adminPassword")}
            type="password"
            autoComplete="new-password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
          />
        </fieldset>
      )}

      {totals && (
        <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-right tabular-nums">
          <dt>{t("subtotal")}</dt>
          <dd>{formatPaise(totals.subtotalPaise)}</dd>
          <dt>{t("discount")}</dt>
          <dd>{formatPaise(totals.discountPaise)}</dd>
          <dt className="text-lg font-semibold">{t("total")}</dt>
          <dd className="text-lg font-semibold">{formatPaise(total)}</dd>
          {received !== null && received < total && (
            <>
              <dt>{t("balance")}</dt>
              <dd>{formatPaise(total - received)}</dd>
            </>
          )}
        </dl>
      )}
      {totals && <p className="text-muted-foreground text-right text-sm">{amountInWords(total, locale)}</p>}

      {(problem || error) && (
        <p role="alert" className="text-destructive text-right text-sm">
          {problem ?? error}
        </p>
      )}
      <div className="flex justify-end">
        <Button size="lg" disabled={!ready || pending} onClick={save}>
          {t("save")}
        </Button>
      </div>
    </div>
  );
}
