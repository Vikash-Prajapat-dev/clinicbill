import { writeAudit } from "@/lib/audit";
import { withRole } from "@/lib/auth/api-guard";
import { db } from "@/lib/db";
import { tallyRows, toTallyCsv } from "@/lib/export";
import { requireRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export const GET = withRole("reports:read", async (request, user) => {
  const { from, to, start, end } = requireRange(new URL(request.url).searchParams);
  const range = { gte: start, lt: end };
  const items = { select: { category: true, amountPaise: true } };

  const [bills, cancelled, payments] = await Promise.all([
    db.bill.findMany({ where: { createdAt: range, kind: { not: "IPD_INTERIM" } }, include: { items }, orderBy: { createdAt: "asc" } }),
    db.bill.findMany({ where: { cancelledAt: range, kind: { not: "IPD_INTERIM" } }, include: { items }, orderBy: { cancelledAt: "asc" } }),
    db.payment.findMany({ where: { at: range }, orderBy: { at: "asc" } }),
  ]);
  const rows = tallyRows({ bills, cancelled, payments });
  await writeAudit(db, request, {
    actorUserId: user.id,
    action: "EXPORT",
    entity: "Report",
    entityId: "tally.csv",
    meta: { from, to, rows: rows.length },
  });

  return new Response(toTallyCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tally-${from}-to-${to}.csv"`,
    },
  });
});
