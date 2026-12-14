import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CSV_PROBLEMS } from "../lib/services-csv";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

const keys = (value: object, prefix = ""): string[] =>
  Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

const srcDir = fileURLToPath(new URL("..", import.meta.url));
const sources = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
  .map((file) => readFileSync(join(srcDir, file), "utf8"))
  .join("\n");
const found = (pattern: RegExp) => [...new Set([...sources.matchAll(pattern)].map((match) => match[1]!))].sort();

describe("messages", () => {
  it("has every English message in Hindi and vice versa", () => {
    expect(keys(hi).sort()).toEqual(keys(en).sort());
  });

  it("says every API error code", () => {
    const codes = found(/new ApiError\(\s*\d+,\s*"([A-Z_]+)"/g);
    expect(codes.length).toBeGreaterThan(20);
    expect(codes.filter((code) => !(code in hi.errors))).toEqual([]);
  });

  it("says every CSV import problem", () => {
    expect(Object.keys(hi.csv).sort()).toEqual([...CSV_PROBLEMS].sort());
  });

  it("names every audit action and record type", () => {
    expect(found(/action: "([A-Z_]+)"/g).filter((code) => !(code in hi.audit.actions))).toEqual([]);
    expect(found(/entity: "([A-Za-z]+)"/g).filter((name) => !(name in hi.audit.entities))).toEqual([]);
  });
});
