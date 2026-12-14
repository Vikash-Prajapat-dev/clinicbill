import { NextResponse } from "next/server";
import { withRole } from "@/lib/auth/api-guard";
import { collectionReport, requireRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export const GET = withRole("reports:read", async (request) => {
  const { from, to, start, end } = requireRange(new URL(request.url).searchParams);
  return NextResponse.json({ from, to, ...(await collectionReport(start, end)) });
});
