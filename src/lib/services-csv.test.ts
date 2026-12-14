import { describe, expect, it } from "vitest";
import { parseServicesCsv, planImport, toServicesCsv } from "./services-csv";

const header = "category,name_en,name_hi,rate,gst,active";
const ecg = {
  id: "s1",
  category: "Radiology",
  nameEn: "ECG",
  nameHi: "ईसीजी",
  ratePaise: 20000,
  gstApplicable: false,
  active: true,
};

describe("parseServicesCsv", () => {
  it("reads rupees as paise, Hindi, quotes, blanks and a byte-order mark", () => {
    const { rows, errors } = parseServicesCsv(`﻿${header}\nLaboratory,"Sugar, fasting",शर्करा,"1,250.5",,no\n\n`);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { category: "Laboratory", nameEn: "Sugar, fasting", nameHi: "शर्करा", ratePaise: 125050, gstApplicable: undefined, active: false },
    ]);
  });

  it.each(["-5", "12.345", "abc", "", "1e3"])("rejects the rate %j", (rate) => {
    expect(parseServicesCsv(`${header}\nLab,CBC,सीबीसी,${rate},,`).errors).toHaveLength(1);
  });

  it("reports the line of each bad row", () => {
    const { errors } = parseServicesCsv(`${header}\nLab,CBC,सीबीसी,250,,\nLab,,x,1,maybe,`);
    // Codes, not sentences: the screen says them in the reader's language.
    expect(errors).toEqual([{ line: 3, problems: ["NAME_EN", "GST"] }]);
  });

  it("rejects the same service twice", () => {
    const { errors } = parseServicesCsv(`${header}\nLab,CBC,सीबीसी,250,,\nlab,cbc,सीबीसी,300,,`);
    expect(errors[0]?.problems).toEqual(["DUPLICATE"]);
  });

  it("rejects missing columns and a non-UTF-8 file", () => {
    expect(parseServicesCsv("category,name_en\nLab,CBC").errors[0]).toEqual({
      line: 1,
      problems: ["MISSING_COLUMNS"],
      detail: "name_hi, rate",
    });
    expect(parseServicesCsv(`${header}\nLab,CBC,��,250,,`).errors[0]?.problems).toEqual(["NOT_UTF8"]);
  });
});

describe("planImport", () => {
  it("separates new, changed and unchanged rows", () => {
    const plan = planImport(
      [
        { category: "radiology", nameEn: "ecg", nameHi: "ईसीजी", ratePaise: 25000 },
        { category: "RADIOLOGY", nameEn: "X-ray", nameHi: "एक्स-रे", ratePaise: 35000 },
      ],
      [ecg],
    );
    expect(plan.update).toEqual([{ ...ecg, ratePaise: 25000 }]);
    expect(plan.create).toEqual([expect.objectContaining({ category: "Radiology", nameEn: "X-ray", active: true })]);
    expect(planImport([ecg], [ecg])).toEqual({ create: [], update: [], unchanged: 1 });
  });

  it("keeps GST and active when the file leaves them blank", () => {
    const current = { ...ecg, gstApplicable: true, active: false };
    const plan = planImport([{ ...ecg, gstApplicable: undefined, active: undefined }], [current]);
    expect(plan.unchanged).toBe(1);
  });
});

describe("toServicesCsv", () => {
  it("round-trips, and disarms spreadsheet formulas", () => {
    const risky = { ...ecg, nameEn: "=HYPERLINK(1)" };
    const csv = toServicesCsv([risky]);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(parseServicesCsv(csv).rows[0]).toMatchObject({ nameEn: "=HYPERLINK(1)", nameHi: "ईसीजी", ratePaise: 20000 });
  });
});
