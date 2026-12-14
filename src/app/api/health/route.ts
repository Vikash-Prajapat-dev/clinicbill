import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Public on purpose: used by Docker's healthcheck. Returns no hospital data. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", database: "ok" });
  } catch (error) {
    console.error("Health check failed", error);
    return NextResponse.json(
      { error: { code: "DATABASE_UNAVAILABLE", message: "Cannot reach the database" } },
      { status: 503 },
    );
  }
}
