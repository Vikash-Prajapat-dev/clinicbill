"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Field, SelectField } from "@/components/field";
import { PatientPicker, type PatientSummary } from "@/components/patient-picker";
import { Button } from "@/components/ui/button";
import { callApi, useErrorText } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";

type Daily = { id: string; nameEn: string; nameHi: string; ratePaise: number };

export function AdmitForm({ rooms, doctors }: { rooms: Daily[]; doctors: { id: string; name: string }[] }) {
  const t = useTranslations("ipd");
  const hindi = useLocale() === "hi";
  const router = useRouter();
  const errorText = useErrorText();
  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const nursingDefault = rooms.find((r) => /nursing/i.test(r.nameEn))?.id ?? "";
  const label = (r: Daily) => `${hindi ? r.nameHi : r.nameEn} · ${formatPaise(r.ratePaise)}`;

  async function admit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!patient) return;
    const form = new FormData(event.currentTarget);
    const admittedAt = String(form.get("admittedAt"));
    setPending(true);
    setError(null);
    const result = await callApi<{ admission: { id: string } }>("/api/admissions", "POST", {
      patientId: patient.id,
      bedLabel: form.get("bedLabel"),
      roomServiceId: form.get("room"),
      nursingServiceId: form.get("nursing") || undefined,
      doctorId: form.get("doctor") || undefined,
      // The field holds this PC's local time.
      admittedAt: admittedAt ? new Date(admittedAt).toISOString() : undefined,
    });
    if (!result.ok) {
      setPending(false);
      return setError(errorText(result.error));
    }
    router.push(`/ipd/${result.data.admission.id}`);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("admit")}</h1>
      <PatientPicker selected={patient} onSelect={setPatient} />
      {rooms.length === 0 && <p className="text-destructive text-sm">{t("noRooms")}</p>}

      <form onSubmit={admit} className="grid gap-3 sm:grid-cols-2">
        <Field label={t("bed")} name="bedLabel" required maxLength={20} />
        <Field label={t("admittedAt")} name="admittedAt" type="datetime-local" />
        <SelectField label={t("roomCharge")} name="room" required defaultValue="">
          <option value="" disabled>
            —
          </option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {label(r)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t("nursingCharge")} name="nursing" defaultValue={nursingDefault}>
          <option value="">{t("noNursing")}</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {label(r)}
            </option>
          ))}
        </SelectField>
        {doctors.length > 0 && (
          <SelectField label={t("doctor")} name="doctor" defaultValue="">
            <option value="">{t("noDoctor")}</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </SelectField>
        )}
        <p className="text-muted-foreground text-sm sm:col-span-2">{t("dayRule")}</p>
        {error && (
          <p role="alert" className="text-destructive text-sm sm:col-span-2">
            {error}
          </p>
        )}
        <Button type="submit" className="justify-self-start" disabled={!patient || pending}>
          {t("admit")}
        </Button>
      </form>
    </div>
  );
}
