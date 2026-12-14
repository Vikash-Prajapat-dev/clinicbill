import { getTranslations } from "next-intl/server";
import { PrintButton } from "@/components/print-button";
import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";

/** The displayed rate board (Clinical Establishments Rules): always English and Hindi together. */
export default async function RateBoardPage() {
  await requirePageUser("services:read");
  const [hospital, services, en, hi, common] = await Promise.all([
    db.hospital.findFirst(),
    db.service.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { nameEn: "asc" }] }),
    getTranslations({ locale: "en" }),
    getTranslations({ locale: "hi" }),
    getTranslations("common"),
  ]);
  const categories = [...new Set(services.map((s) => s.category))];
  const both = (key: string) => `${en(key)} / ${hi(key)}`;
  // Categories an admin invents have no translation; show them as typed.
  const categoryName = (name: string) => (hi.has(`categories.${name}`) ? `${name} / ${hi(`categories.${name}`)}` : name);

  return (
    <div className="space-y-4">
      <div className="flex justify-end print:hidden">
        <PrintButton label={common("print")} />
      </div>
      <header className="text-center">
        {hospital && (
          <>
            <h1 className="text-2xl font-bold">{hospital.name}</h1>
            <p className="text-sm">
              {hospital.address} · {hospital.phone}
            </p>
          </>
        )}
        <h2 className="text-primary mt-2 text-xl font-semibold">{both("rateBoard.title")}</h2>
      </header>
      {categories.map((category) => (
        <table key={category} className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th colSpan={2} className="bg-accent border p-2 text-left">
                {categoryName(category)}
              </th>
            </tr>
            <tr>
              <th className="border p-1 text-left">{both("rateBoard.service")}</th>
              <th className="w-40 border p-1 text-right">{both("rateBoard.rate")}</th>
            </tr>
          </thead>
          <tbody>
            {services
              .filter((s) => s.category === category)
              .map((s) => (
                <tr key={s.id} className="break-inside-avoid">
                  <td className="border p-1">
                    {s.nameEn} <span lang="hi">/ {s.nameHi}</span>
                  </td>
                  <td className="border p-1 text-right tabular-nums">{formatPaise(s.ratePaise)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      ))}
      <p className="text-muted-foreground text-xs">
        {en("rateBoard.note")} {hi("rateBoard.note")}
      </p>
    </div>
  );
}
