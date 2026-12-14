import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export type CurrentUser = { id: string; name: string; role: Role };

/**
 * The signed-in user as the database sees them now, not as the session cookie remembers them,
 * so deactivation, role changes and password resets take effect on the next request.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true, active: true, sessionVersion: true },
  });
  if (!user?.active || user.sessionVersion !== session.user.sessionVersion) return null;

  return { id: user.id, name: user.name, role: user.role };
}
