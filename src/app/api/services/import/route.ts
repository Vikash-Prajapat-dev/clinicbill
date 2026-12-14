import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { withRole } from "@/lib/auth/api-guard";
import { db } from "@/lib/db";
import { ApiError, readJson } from "@/lib/http";
import { parseServicesCsv, planImport } from "@/lib/services-csv";
import { importServicesSchema } from "@/lib/validation/service";

/** All or nothing: one bad row means no changes. `dryRun` previews the counts. */
export const POST = withRole("services:write", async (request, user) => {
  const { csv, dryRun } = await readJson(request, importServicesSchema);
  const { rows, errors } = parseServicesCsv(csv);
  if (errors.length > 0) {
    throw new ApiError(400, "CSV_INVALID", "The CSV has errors", errors.slice(0, 50));
  }

  const summary = await db.$transaction(
    async (tx) => {
      const plan = planImport(rows, await tx.service.findMany());
      const counts = { created: plan.create.length, updated: plan.update.length, unchanged: plan.unchanged };
      if (dryRun) return counts;

      if (plan.create.length > 0) await tx.service.createMany({ data: plan.create });
      for (const { id, ...data } of plan.update) {
        await tx.service.update({ where: { id }, data });
      }
      await writeAudit(tx, request, {
        actorUserId: user.id,
        action: "SERVICE_IMPORT",
        entity: "Service",
        entityId: "csv",
        meta: { ...counts, updatedIds: plan.update.map((s) => s.id) },
      });
      return counts;
    },
    { timeout: 60_000 },
  );
  return NextResponse.json({ dryRun, ...summary });
});
