"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Field, SelectField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { callApi, useErrorText } from "@/lib/api-client";

export type PatientSummary = {
  id: string;
  uhid: string;
  name: string;
  phone: string;
  age: number;
  sex: "MALE" | "FEMALE" | "OTHER";
};

type Props = { selected: PatientSummary | null; onSelect: (patient: PatientSummary | null) => void };

export function PatientPicker({ selected, onSelect }: Props) {
  const t = useTranslations("patient");
  const common = useTranslations("common");
  const errorText = useErrorText();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; patients: PatientSummary[] } | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const q = query.trim();

  useEffect(() => {
    if (q.length < 3) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await callApi<{ patients: PatientSummary[] }>(`/api/patients?q=${encodeURIComponent(q)}`, "GET");
      if (stale) return;
      if (result.ok) setFound({ query: q, patients: result.data.patients });
      setError(result.ok ? null : errorText(result.error));
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // errorText is a new function on every render; search again only when the text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    const result = await callApi<{ patient: PatientSummary }>("/api/patients", "POST", {
      name: form.get("name"),
      phone: form.get("phone"),
      age: Number(form.get("age")),
      sex: form.get("sex"),
      consent: form.get("consent") === "on",
    });
    setPending(false);
    if (!result.ok) return setError(errorText(result.error));
    setError(null);
    setAdding(false);
    onSelect(result.data.patient);
  }

  const describe = (p: PatientSummary) => `${p.name} · ${p.age} / ${t(`sex.${p.sex}`)} · ${p.phone} · ${p.uhid}`;

  if (selected) {
    return (
      <div className="bg-accent text-accent-foreground flex flex-wrap items-center gap-2 rounded-md p-3 text-sm">
        <span className="mr-auto font-medium">{describe(selected)}</span>
        <Button size="sm" variant="outline" onClick={() => onSelect(null)}>
          {t("change")}
        </Button>
      </div>
    );
  }

  const results = found && found.query === q ? found.patients : null;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          aria-label={t("search")}
          placeholder={t("search")}
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button variant="outline" onClick={() => setAdding(!adding)}>
          {t("new")}
        </Button>
      </div>

      {results && !adding && (
        <ul className="divide-y rounded-md border text-sm">
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" className="hover:bg-muted w-full p-2 text-left" onClick={() => onSelect(p)}>
                {describe(p)}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="text-muted-foreground p-2">{t("none")}</li>}
        </ul>
      )}

      {adding && (
        <form onSubmit={register} className="grid gap-3 rounded-md border p-3 sm:grid-cols-3">
          <Field label={t("name")} name="name" required maxLength={80} />
          <Field
            label={t("phone")}
            name="phone"
            required
            inputMode="numeric"
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            defaultValue={/^[6-9]\d{0,9}$/.test(q) ? q : ""}
          />
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("age")} name="age" type="number" required min={0} max={130} />
            <SelectField label={t("sexLabel")} name="sex" required defaultValue="">
              <option value="" disabled>
                —
              </option>
              {(["FEMALE", "MALE", "OTHER"] as const).map((sex) => (
                <option key={sex} value={sex}>
                  {t(`sex.${sex}`)}
                </option>
              ))}
            </SelectField>
          </div>
          <label className="flex items-start gap-2 text-sm sm:col-span-3">
            <input type="checkbox" name="consent" required className="mt-1" />
            {t("consent")}
          </label>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit" disabled={pending}>
              {t("register")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setAdding(false)}>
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
