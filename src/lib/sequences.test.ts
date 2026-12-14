import type { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { nextBillNo, nextUhid } from "./sequences";

/** Stands in for the counters table: one row per key, incremented in place. */
function fakeTx() {
  const counters = new Map<string, number>();
  return {
    $queryRaw: async (_sql: TemplateStringsArray, key: string) => {
      const value = (counters.get(key) ?? 0) + 1;
      counters.set(key, value);
      return [{ value }];
    },
  } as unknown as Prisma.TransactionClient;
}

describe("bill numbers", () => {
  it("run without gaps within a financial year", async () => {
    const tx = fakeTx();
    const date = new Date("2026-12-14T10:00:00+05:30");
    expect((await nextBillNo(tx, date)).billNo).toBe("CB/2026-27/0001");
    expect((await nextBillNo(tx, date)).billNo).toBe("CB/2026-27/0002");
    expect((await nextBillNo(tx, date)).billNo).toBe("CB/2026-27/0003");
  });

  it("reset at midnight IST on 1 April, and 31 March keeps its own sequence", async () => {
    const tx = fakeTx();
    const lastMoment = new Date("2027-03-31T23:59:59.999+05:30");
    const firstMoment = new Date("2027-04-01T00:00:00+05:30");

    expect(await nextBillNo(tx, lastMoment)).toEqual({ fy: "2026-27", billNo: "CB/2026-27/0001" });
    expect(await nextBillNo(tx, firstMoment)).toEqual({ fy: "2027-28", billNo: "CB/2027-28/0001" });
    expect(await nextBillNo(tx, lastMoment)).toEqual({ fy: "2026-27", billNo: "CB/2026-27/0002" });
    expect(await nextBillNo(tx, firstMoment)).toEqual({ fy: "2027-28", billNo: "CB/2027-28/0002" });
  });

  it("do not share a sequence with patient numbers", async () => {
    const tx = fakeTx();
    expect(await nextUhid(tx)).toBe("UH000001");
    expect((await nextBillNo(tx, new Date("2026-12-14T00:00:00Z"))).billNo).toBe("CB/2026-27/0001");
    expect(await nextUhid(tx)).toBe("UH000002");
  });
});
