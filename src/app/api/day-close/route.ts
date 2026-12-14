import { NextResponse } from "next/server";
import { withRole } from "@/lib/auth/api-guard";
import { closeDay, dayCloseSchema } from "@/lib/day-close";
import { readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = withRole("day:close", async (request, user) => {
  const input = await readJson(request, dayCloseSchema);
  return NextResponse.json({ dayClose: await closeDay(request, user, input) }, { status: 201 });
});
