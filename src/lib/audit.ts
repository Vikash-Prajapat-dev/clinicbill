import type { Prisma } from "@prisma/client";

type AuditEntry = {
  actorUserId: string;
  action: string;
  entity: string;
  entityId: string;
  meta?: Prisma.InputJsonValue;
};

/** Call inside the same transaction as the change it records. Never put passwords in `meta`. */
export async function writeAudit(tx: Prisma.TransactionClient, request: Request, entry: AuditEntry) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  await tx.auditLog.create({ data: { ...entry, ip } });
}
