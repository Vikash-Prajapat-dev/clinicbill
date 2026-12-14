"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { callApi, useErrorText, type ApiFailure } from "@/lib/api-client";
import type { CsvError } from "@/lib/services-csv";

type Summary = { created: number; updated: number; unchanged: number };

/** Choosing a file only previews it. Nothing changes until "Import now". */
export function CsvImport({ onClose }: { onClose: () => void }) {
  const t = useTranslations("rateList");
  const problems = useTranslations("csv");
  const common = useTranslations("common");
  const router = useRouter();
  const errorText = useErrorText();
  const [csv, setCsv] = useState<string | null>(null);
  const [preview, setPreview] = useState<Summary | null>(null);
  const [done, setDone] = useState<Summary | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [pending, setPending] = useState(false);

  async function send(text: string, dryRun: boolean) {
    setPending(true);
    setFailure(null);
    const result = await callApi<Summary>("/api/services/import", "POST", { csv: text, dryRun });
    setPending(false);
    if (!result.ok) return setFailure(result.error);
    if (dryRun) return setPreview(result.data);
    setPreview(null);
    setDone(result.data);
    router.refresh();
  }

  async function choose(file: File | undefined) {
    setPreview(null);
    setDone(null);
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    await send(text, true);
  }

  const rowErrors = failure?.code === "CSV_INVALID" ? (failure.details as CsvError[]) : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("importCsv")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-muted-foreground text-sm">{t("importHelp")}</p>
        <Input type="file" accept=".csv,text/csv" aria-label={t("chooseFile")} onChange={(e) => choose(e.target.files?.[0])} />
        {pending && <p>{common("working")}</p>}
        {preview && <p>{t("preview", preview)}</p>}
        {done && <p role="status">{t("imported", done)}</p>}
        {failure && (
          <div role="alert" className="text-destructive text-sm">
            <p>{errorText(failure)}</p>
            <ul className="list-disc pl-5">
              {rowErrors.map((row) => (
                <li key={row.line}>
                  {t("line", {
                    line: row.line,
                    message: row.problems.map((problem) => problems(problem, { detail: row.detail ?? "" })).join("; "),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex gap-2">
          {preview && csv && (
            <Button disabled={pending} onClick={() => send(csv, false)}>
              {t("confirmImport")}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {common("cancel")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
