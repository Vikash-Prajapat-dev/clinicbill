/** Removes names and phone numbers from long-finished records. Amounts and bill numbers stay. */
import { db } from "@/lib/db";

const DEFAULT_DAYS = 90;
/** A smaller value is more likely a typing mistake than a policy, and this cannot be undone. */
const MIN_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** RETENTION_DAYS; null turns the job off. */
export function retentionDays(value: string | undefined): number | null {
  if (!value?.trim()) return DEFAULT_DAYS;
  const days = Number(value);
  return Number.isInteger(days) && days >= MIN_DAYS ? days : null;
}

/**
 * A patient is anonymised once nothing about them is recent or unfinished: no bill, cancellation,
 * stay or money in the period, nobody admitted, and nothing owed in either direction.
 */
export async function runRetention(days: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - days * DAY_MS);

  return db.$transaction(async (tx) => {
    const gone = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "patients" p SET "name" = 'Anonymised', "phone" = '', "address" = NULL, "anonymised" = TRUE
      WHERE NOT p."anonymised" AND p."created_at" < ${cutoff}
        AND NOT EXISTS (SELECT 1 FROM "bills" b WHERE b."patient_id" = p."id"
          AND (b."created_at" >= ${cutoff} OR b."cancelled_at" >= ${cutoff}))
        AND NOT EXISTS (SELECT 1 FROM "admissions" a WHERE a."patient_id" = p."id"
          AND (a."status" = 'ADMITTED' OR a."discharged_at" >= ${cutoff}))
        AND NOT EXISTS (SELECT 1 FROM "payments" m
          LEFT JOIN "bills" b ON b."id" = m."bill_id" LEFT JOIN "admissions" a ON a."id" = m."admission_id"
          WHERE (b."patient_id" = p."id" OR a."patient_id" = p."id") AND m."at" >= ${cutoff})
        AND NOT EXISTS (SELECT 1 FROM "bills" b
          WHERE b."patient_id" = p."id" AND b."status" = 'ACTIVE' AND b."kind" <> 'IPD_INTERIM'
            AND b."total_paise" <> (SELECT COALESCE(SUM(CASE WHEN m."kind" = 'REFUND' THEN -m."amount_paise"
              ELSE m."amount_paise" END), 0) FROM "payments" m WHERE m."bill_id" = b."id"))
        AND NOT EXISTS (SELECT 1 FROM "admissions" a JOIN "payments" m ON m."admission_id" = a."id"
          WHERE a."patient_id" = p."id" AND m."bill_id" IS NULL
          GROUP BY a."id" HAVING SUM(CASE WHEN m."kind" = 'REFUND' THEN -m."amount_paise" ELSE m."amount_paise" END) <> 0)
      RETURNING p."id"`;

    if (gone.length > 0) {
      const meta = { days, count: gone.length, ids: gone.map((row) => row.id) };
      await tx.auditLog.create({
        data: { action: "PATIENT_ANONYMISE", entity: "Patient", entityId: "retention", meta },
      });
    }
    return gone.length;
  });
}
