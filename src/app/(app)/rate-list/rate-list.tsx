"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Service } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { callApi, useErrorText } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";
import { CsvImport } from "./csv-import";
import { ServiceForm } from "./service-form";

export function RateList({ services, canEdit }: { services: Service[]; canEdit: boolean }) {
  const t = useTranslations("rateList");
  const common = useTranslations("common");
  const categoryNames = useTranslations("categories");
  const router = useRouter();
  const errorText = useErrorText();
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<{ kind: "form"; service?: Service } | { kind: "import" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const visible = services.filter((s) =>
    [s.nameEn, s.nameHi, s.category].some((value) => value.toLowerCase().includes(needle)),
  );
  const categories = [...new Set(services.map((s) => s.category))];

  async function setActive(service: Service, active: boolean) {
    const result = await callApi("/api/services", "PATCH", { id: service.id, active });
    setError(result.ok ? null : errorText(result.error));
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">{t("title")}</h1>
        {canEdit && (
          <>
            <Button onClick={() => setPanel({ kind: "form" })}>{t("addService")}</Button>
            <Button variant="outline" onClick={() => setPanel({ kind: "import" })}>
              {t("importCsv")}
            </Button>
          </>
        )}
        <Button variant="outline" asChild>
          <a href="/api/services/export">{t("exportCsv")}</a>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/rate-board">{common("print")}</Link>
        </Button>
      </div>

      {panel?.kind === "form" && (
        <ServiceForm key={panel.service?.id ?? "new"} service={panel.service} categories={categories} onClose={() => setPanel(null)} />
      )}
      {panel?.kind === "import" && <CsvImport onClose={() => setPanel(null)} />}

      <Input aria-label={t("search")} placeholder={t("search")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("category")}</TableHead>
              <TableHead>{t("nameEn")}</TableHead>
              <TableHead>{t("nameHi")}</TableHead>
              <TableHead className="text-right">{t("rate")}</TableHead>
              <TableHead>{common("status")}</TableHead>
              {canEdit && <TableHead>{common("actions")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((service) => (
              <TableRow key={service.id}>
                <TableCell>
                  {/* Categories an admin invents have no translation; show them as typed. */}
                  {categoryNames.has(service.category) ? categoryNames(service.category) : service.category}
                </TableCell>
                <TableCell>{service.nameEn}</TableCell>
                <TableCell lang="hi">{service.nameHi}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPaise(service.ratePaise)}</TableCell>
                <TableCell>
                  <Badge variant={service.active ? "default" : "secondary"}>
                    {common(service.active ? "active" : "inactive")}
                  </Badge>
                </TableCell>
                {canEdit && (
                  <TableCell className="space-x-2">
                    <Button size="sm" variant="outline" onClick={() => setPanel({ kind: "form", service })}>
                      {common("edit")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setActive(service, !service.active)}>
                      {t(service.active ? "deactivate" : "activate")}
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
