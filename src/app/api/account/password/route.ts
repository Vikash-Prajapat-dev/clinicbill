import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { assertNotDemo, withRole } from "@/lib/auth/api-guard";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { loginLimiter } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { ApiError, readJson } from "@/lib/http";
import { changePasswordSchema } from "@/lib/validation/user";

/** Change your own password. This ends all your sessions, so you sign in again. */
export const POST = withRole("account:password", async (request, user) => {
  assertNotDemo();
  const { currentPassword, newPassword } = await readJson(request, changePasswordSchema);

  const key = `password:${user.id}`;
  if (loginLimiter.isBlocked(key)) {
    throw new ApiError(429, "RATE_LIMITED", "Too many attempts. Try again in 15 minutes.");
  }
  const record = await db.user.findUnique({ where: { id: user.id } });
  if (!record || !(await verifyPassword(currentPassword, record.passwordHash))) {
    loginLimiter.recordFailure(key);
    throw new ApiError(400, "WRONG_PASSWORD", "Current password is wrong");
  }
  loginLimiter.reset(key);
  const passwordHash = await hashPassword(newPassword);

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, sessionVersion: { increment: 1 } } });
    await writeAudit(tx, request, { actorUserId: user.id, action: "PASSWORD_CHANGE", entity: "User", entityId: user.id });
  });
  return NextResponse.json({ ok: true });
});
