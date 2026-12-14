import { db } from "@/lib/db";
import { loginSchema } from "@/lib/validation/user";
import { hashPassword, verifyPassword } from "./password";
import { isSignInLocked, loginLimiter } from "./rate-limit";

export type LoginResult =
  | { status: "ok"; user: { id: string; name: string; sessionVersion: number } }
  | { status: "invalid" }
  | { status: "rate_limited" };

// Compared against when the phone is unknown, so timing does not reveal which phones exist.
let dummyHash: Promise<string> | undefined;

export async function authenticate(credentials: unknown): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) return { status: "invalid" };
  const { phone, password } = parsed.data;

  if (isSignInLocked(phone)) return { status: "rate_limited" };

  const user = await db.user.findUnique({ where: { phone } });
  dummyHash ??= hashPassword("not-a-real-password");
  const matches = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));

  if (!user?.active || !matches) {
    loginLimiter.recordFailure(phone);
    return { status: "invalid" };
  }

  loginLimiter.reset(phone);
  return { status: "ok", user: { id: user.id, name: user.name, sessionVersion: user.sessionVersion } };
}
