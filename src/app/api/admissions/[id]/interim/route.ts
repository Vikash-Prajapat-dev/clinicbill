import { NextResponse } from "next/server";
import { z } from "zod";
import { createInterimBill } from "@/lib/admissions";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("ipd:manage", async (request, user, id) => {
  await readJson(request, z.object({}));
  return NextResponse.json({ bill: await createInterimBill(request, user, id) }, { status: 201 });
});
