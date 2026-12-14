/**
 * Gap-free numbers from the counters table. Always call inside the transaction that uses the number:
 * the row stays locked until commit, and a rollback gives the number back.
 */
import type { Prisma } from "@prisma/client";
import { financialYear, formatBillNo } from "./billing";

async function nextValue(tx: Prisma.TransactionClient, key: string): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "counters" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "counters"."value" + 1
    RETURNING "value"`;
  return rows[0]!.value;
}

export async function nextBillNo(tx: Prisma.TransactionClient, date: Date) {
  const fy = financialYear(date);
  return { fy, billNo: formatBillNo(fy, await nextValue(tx, `BILL:${fy}`)) };
}

export async function nextUhid(tx: Prisma.TransactionClient): Promise<string> {
  return `UH${String(await nextValue(tx, "UHID")).padStart(6, "0")}`;
}
