import Papa from "papaparse";
import { paiseToRupeeString, rupeesToPaise } from "./money";

export const CSV_COLUMNS = ["category", "name_en", "name_hi", "rate", "gst", "active"] as const;
const REQUIRED_COLUMNS = ["category", "name_en", "name_hi", "rate"] as const;
const MAX_ROWS = 2000;

export type ServiceRow = {
  category: string;
  nameEn: string;
  nameHi: string;
  ratePaise: number;
  /** undefined: keep the current value, or use the default for a new service. */
  gstApplicable?: boolean;
  active?: boolean;
};

/** What can be wrong with a file or a row. Each has a message in both languages. */
export const CSV_PROBLEMS = [
  "NOT_UTF8",
  "MISSING_COLUMNS",
  "NO_SERVICES",
  "TOO_MANY",
  "CATEGORY",
  "NAME_EN",
  "NAME_HI",
  "RATE",
  "GST",
  "ACTIVE",
  "COLUMNS",
  "DUPLICATE",
] as const;
export type CsvProblem = (typeof CSV_PROBLEMS)[number];

export type CsvError = { line: number; problems: CsvProblem[]; detail?: string };

export type ExistingService = Required<ServiceRow> & { id: string };

export type ImportPlan = {
  create: Required<ServiceRow>[];
  update: ExistingService[];
  unchanged: number;
};

export const serviceKey = (category: string, nameEn: string) =>
  `${category.trim().toLowerCase()}\u0000${nameEn.trim().toLowerCase()}`;

function parseFlag(value: string): boolean | undefined | null {
  const text = value.trim().toLowerCase();
  if (text === "") return undefined;
  if (["yes", "true", "1"].includes(text)) return true;
  if (["no", "false", "0"].includes(text)) return false;
  return null;
}

// Spreadsheets run cells starting with these as formulas.
const FORMULA_START = /^[=+\-@\t\r]/;
export const escapeCell =(value: string) => (FORMULA_START.test(value) ? `'${value}` : value);
const unescapeCell = (value: string) =>
  value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;

export function parseServicesCsv(text: string): { rows: ServiceRow[]; errors: CsvError[] } {
  const fail = (problem: CsvProblem, detail?: string): { rows: ServiceRow[]; errors: CsvError[] } => ({
    rows: [],
    errors: [{ line: 1, problems: [problem], detail }],
  });

  // U+FFFD means the file was not saved as UTF-8 and Hindi text is already lost.
  if (text.includes("�")) return fail("NOT_UTF8");

  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    delimiter: ",",
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });
  const headers = parsed.meta.fields ?? [];
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length > 0) return fail("MISSING_COLUMNS", missing.join(", "));
  if (parsed.data.length === 0) return fail("NO_SERVICES");
  if (parsed.data.length > MAX_ROWS) return fail("TOO_MANY", String(MAX_ROWS));

  const rows: ServiceRow[] = [];
  const errors: CsvError[] = [];
  const seen = new Set<string>();

  parsed.data.forEach((record, index) => {
    const line = index + 2; // the header is line 1
    const cell = (column: string) => unescapeCell((record[column] ?? "").trim());
    const category = cell("category");
    const nameEn = cell("name_en");
    const nameHi = cell("name_hi");
    const ratePaise = rupeesToPaise(cell("rate"));
    const gstApplicable = parseFlag(cell("gst"));
    const active = parseFlag(cell("active"));

    const problems: CsvProblem[] = [];
    if (!category || category.length > 60) problems.push("CATEGORY");
    if (!nameEn || nameEn.length > 120) problems.push("NAME_EN");
    if (!nameHi || nameHi.length > 120) problems.push("NAME_HI");
    if (ratePaise === null) problems.push("RATE");
    if (gstApplicable === null) problems.push("GST");
    if (active === null) problems.push("ACTIVE");
    if (parsed.errors.some((error) => error.row === index)) problems.push("COLUMNS");

    const key = serviceKey(category, nameEn);
    if (seen.has(key)) problems.push("DUPLICATE");
    seen.add(key);

    if (problems.length > 0 || ratePaise === null || gstApplicable === null || active === null) {
      errors.push({ line, problems });
    } else {
      rows.push({ category, nameEn, nameHi, ratePaise, gstApplicable, active });
    }
  });

  return { rows, errors };
}

/** Services are matched on category and English name, ignoring capitals. Nothing is removed. */
export function planImport(rows: ServiceRow[], existing: ExistingService[]): ImportPlan {
  const byKey = new Map(existing.map((s) => [serviceKey(s.category, s.nameEn), s]));
  const categories = new Map(existing.map((s) => [s.category.toLowerCase(), s.category]));
  const plan: ImportPlan = { create: [], update: [], unchanged: 0 };

  for (const row of rows) {
    const current = byKey.get(serviceKey(row.category, row.nameEn));
    if (!current) {
      // "laboratory" must join "Laboratory", not start a second category.
      const lower = row.category.toLowerCase();
      const category = categories.get(lower) ?? row.category;
      categories.set(lower, category);
      plan.create.push({ ...row, category, gstApplicable: row.gstApplicable ?? false, active: row.active ?? true });
      continue;
    }
    const next: ExistingService = {
      ...current,
      nameHi: row.nameHi,
      ratePaise: row.ratePaise,
      gstApplicable: row.gstApplicable ?? current.gstApplicable,
      active: row.active ?? current.active,
    };
    const changed =
      next.nameHi !== current.nameHi ||
      next.ratePaise !== current.ratePaise ||
      next.gstApplicable !== current.gstApplicable ||
      next.active !== current.active;
    if (changed) plan.update.push(next);
    else plan.unchanged += 1;
  }
  return plan;
}

export function toServicesCsv(services: Required<ServiceRow>[]): string {
  const data = services.map((s) => [
    escapeCell(s.category),
    escapeCell(s.nameEn),
    escapeCell(s.nameHi),
    paiseToRupeeString(s.ratePaise),
    s.gstApplicable ? "yes" : "no",
    s.active ? "yes" : "no",
  ]);
  // The byte-order mark makes Excel read the Hindi correctly.
  return `﻿${Papa.unparse({ fields: [...CSV_COLUMNS], data })}\r\n`;
}
