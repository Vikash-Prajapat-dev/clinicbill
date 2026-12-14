/** Nightly reset of the public demo. This empties every table, so it refuses unless it is sure. */
import { timingSafeEqual } from "node:crypto";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { DEMO_HOSPITAL, DEMO_PASSWORD } from "@/lib/demo";
import { seedDemo } from "@/lib/demo-seed";
import { ApiError } from "@/lib/http";

const MIN_SECRET_LENGTH = 16;

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. No secret set means nobody gets in. */
export function isScheduler(request: Request, secret = process.env.CRON_SECRET ?? ""): boolean {
  if (secret.length < MIN_SECRET_LENGTH) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function resetDemo() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  return db.$transaction(
    async (tx) => {
      // A second guard after DEMO_MODE: never empty a database that holds someone's real records.
      const hospitals = await tx.hospital.findMany({ select: { name: true } });
      const isDemoData =
        hospitals.length > 0
          ? hospitals.every((hospital) => hospital.name === DEMO_HOSPITAL)
          : (await tx.user.count()) === 0;
      if (!isDemoData) {
        throw new ApiError(409, "NOT_DEMO_DATA", "This database does not hold demo data. Nothing was changed.");
      }

      const tables = await tx.$queryRaw<{ tablename: string }[]>`
        SELECT tablename FROM pg_tables
        WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'
        ORDER BY tablename`;
      // TRUNCATE, not DELETE: the triggers that stop bills being deleted are meant for real use.
      // The names come from the database's own catalogue, never from a request.
      await tx.$executeRawUnsafe(
        `TRUNCATE ${tables.map((table) => `"${table.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
      return seedDemo(tx, passwordHash);
    },
    { timeout: 50_000, maxWait: 10_000 },
  );
}
