import { NextResponse } from "next/server";
import { isDemo } from "@/lib/demo";
import { isScheduler, resetDemo } from "@/lib/demo-reset";
import { ApiError, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Called once a night by Vercel Cron (vercel.json). Not a user action, so it takes a secret. */
export async function GET(request: Request): Promise<Response> {
  try {
    if (!isDemo()) throw new ApiError(404, "NOT_FOUND", "Not found");
    if (!isScheduler(request)) throw new ApiError(401, "UNAUTHENTICATED", "Not allowed");
    const { patients, bills } = await resetDemo();
    return NextResponse.json({ ok: true, patients, bills });
  } catch (error) {
    return errorResponse(error);
  }
}
