import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { withRole } from "@/lib/auth/api-guard";
import { db } from "@/lib/db";
import { ApiError, readJson } from "@/lib/http";
import { createServiceSchema, updateServiceSchema } from "@/lib/validation/service";

export const dynamic = "force-dynamic";

/** The database constraint is case-sensitive; "ECG" and "ecg" are still the same service. */
async function assertNameFree(category: string, nameEn: string, exceptId?: string) {
  const clash = await db.service.findFirst({
    where: {
      category: { equals: category, mode: "insensitive" },
      nameEn: { equals: nameEn, mode: "insensitive" },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  if (clash) throw new ApiError(409, "CONFLICT", "That service already exists in this category");
}

export const GET = withRole("services:read", async () => {
  const services = await db.service.findMany({ orderBy: [{ category: "asc" }, { nameEn: "asc" }] });
  return NextResponse.json({ services });
});

export const POST = withRole("services:write", async (request, user) => {
  const data = await readJson(request, createServiceSchema);
  await assertNameFree(data.category, data.nameEn);

  const service = await db.$transaction(async (tx) => {
    const created = await tx.service.create({ data });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "SERVICE_CREATE",
      entity: "Service",
      entityId: created.id,
      meta: data,
    });
    return created;
  });
  return NextResponse.json({ service }, { status: 201 });
});

export const PATCH = withRole("services:write", async (request, user) => {
  const { id, ...changes } = await readJson(request, updateServiceSchema);
  const current = await db.service.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "NOT_FOUND", "Service not found");
  await assertNameFree(changes.category ?? current.category, changes.nameEn ?? current.nameEn, id);

  const service = await db.$transaction(async (tx) => {
    const updated = await tx.service.update({ where: { id }, data: changes });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "SERVICE_UPDATE",
      entity: "Service",
      entityId: id,
      meta: { before: current, changes },
    });
    return updated;
  });
  return NextResponse.json({ service });
});
