import { writeAudit } from "@/lib/audit";
import { withRole } from "@/lib/auth/api-guard";
import { balancePaise, istDate, netPaidPaise } from "@/lib/billing";
import { db } from "@/lib/db";
import { toBillsCsv } from "@/lib/export";
import { requireRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export const GET = withRole("reports:read", async (request, user) => {
  const { from, to, start, end } = requireRange(new URL(request.url).searchParams);
  const bills = await db.bill.findMany({
    where: { createdAt: { gte: start, lt: end } },
    include: {
      patient: { select: { name: true, uhid: true } },
      doctor: { select: { name: true } },
      createdBy: { select: { name: true } },
      payments: { select: { kind: true, amountPaise: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const csv = toBillsCsv(
    bills.map((bill) => {
      // Only a live, non-interim bill can be owed on.
      const open = bill.status === "ACTIVE" && bill.kind !== "IPD_INTERIM";
      return {
        billNo: bill.billNo,
        date: istDate(bill.createdAt),
        kind: bill.kind,
        status: bill.status,
        patient: bill.patient.name,
        uhid: bill.patient.uhid,
        doctor: bill.doctor?.name ?? "",
        subtotalPaise: bill.subtotalPaise,
        discountPaise: bill.discountPaise,
        totalPaise: bill.totalPaise,
        paidPaise: netPaidPaise(bill.payments),
        balancePaise: open ? balancePaise(bill.totalPaise, bill.payments) : 0,
        cancelReason: bill.cancelReason ?? "",
        billedBy: bill.createdBy.name,
      };
    }),
  );
  // Patient names leave the system here, so it is on record who took them.
  await writeAudit(db, request, {
    actorUserId: user.id,
    action: "EXPORT",
    entity: "Report",
    entityId: "bills.csv",
    meta: { from, to, rows: bills.length },
  });

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bills-${from}-to-${to}.csv"`,
    },
  });
});
