import { existsSync, readFileSync } from "node:fs";

/** The tests wipe and refill their database, so it must be one made for them. */
export const E2E_PORT = Number(process.env.E2E_PORT || 3020);

function fromEnvFile(): string | undefined {
  if (!existsSync(".env")) return undefined;
  const line = readFileSync(".env", "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
  return line?.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
}

/** E2E_DATABASE_URL, or DATABASE_URL pointed at a database named `clinicbill_e2e`. */
export function e2eDatabaseUrl(): string {
  const explicit = process.env.E2E_DATABASE_URL;
  const base = explicit ?? process.env.DATABASE_URL ?? fromEnvFile();
  if (!base) throw new Error("Set E2E_DATABASE_URL (or DATABASE_URL) to a PostgreSQL address.");
  const url = new URL(base);
  if (!explicit) url.pathname = "/clinicbill_e2e";
  if (!url.pathname.endsWith("_e2e")) {
    throw new Error(`Refusing to wipe "${url.pathname.slice(1)}": the end-to-end database name must end in _e2e.`);
  }
  return url.toString();
}
