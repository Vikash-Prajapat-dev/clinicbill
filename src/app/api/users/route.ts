import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { assertNotDemo, withRole } from "@/lib/auth/api-guard";
import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { ApiError, readJson } from "@/lib/http";
import { createUserSchema, updateUserSchema } from "@/lib/validation/user";

export const dynamic = "force-dynamic";

/** Never send password hashes to the browser. */
const publicFields = { id: true, name: true, phone: true, role: true, active: true } as const;

export const GET = withRole("users:manage", async () => {
  const users = await db.user.findMany({ select: publicFields, orderBy: { name: "asc" } });
  return NextResponse.json({ users });
});

export const POST = withRole("users:manage", async (request, actor) => {
  assertNotDemo();
  const { password, ...data } = await readJson(request, createUserSchema);
  const passwordHash = await hashPassword(password);

  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({ data: { ...data, passwordHash }, select: publicFields });
    await writeAudit(tx, request, {
      actorUserId: actor.id,
      action: "USER_CREATE",
      entity: "User",
      entityId: created.id,
      meta: { name: data.name, role: data.role },
    });
    return created;
  });
  return NextResponse.json({ user }, { status: 201 });
});

export const PATCH = withRole("users:manage", async (request, actor) => {
  assertNotDemo();
  const { id, password, ...changes } = await readJson(request, updateUserSchema);

  // Keeps at least the acting admin able to get back in.
  if (id === actor.id && (changes.role !== undefined || changes.active !== undefined || password !== undefined)) {
    throw new ApiError(400, "CANNOT_CHANGE_SELF", "Use My account for your own password; another admin must change your role");
  }
  const endSessions = password !== undefined || changes.active === false;
  const passwordHash = password ? await hashPassword(password) : undefined;

  const user = await db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { ...changes, passwordHash, ...(endSessions ? { sessionVersion: { increment: 1 } } : {}) },
      select: publicFields,
    });
    await writeAudit(tx, request, {
      actorUserId: actor.id,
      action: "USER_UPDATE",
      entity: "User",
      entityId: id,
      meta: { ...changes, passwordReset: password !== undefined },
    });
    return updated;
  });
  return NextResponse.json({ user });
});
