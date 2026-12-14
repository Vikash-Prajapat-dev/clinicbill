import { NextResponse, type NextRequest } from "next/server";
import { handlers } from "@/auth";
import { loginLimiter } from "@/lib/auth/rate-limit";

export const GET = handlers.GET;

/** Public: this is how people sign in. Direct posts get a proper 429 when locked out. */
export async function POST(request: NextRequest) {
  if (request.nextUrl.pathname.endsWith("/callback/credentials")) {
    const form = await request.clone().formData().catch(() => null);
    const phone = form?.get("phone");
    if (typeof phone === "string" && loginLimiter.isBlocked(phone.trim())) {
      return NextResponse.json(
        { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again in 15 minutes." } },
        { status: 429 },
      );
    }
  }
  return handlers.POST(request);
}
