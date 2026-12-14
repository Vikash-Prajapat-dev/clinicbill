import { NextResponse } from "next/server";
import { dischargeAdmission } from "@/lib/admissions";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { readJson } from "@/lib/http";
import { dischargeSchema } from "@/lib/validation/admission";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("ipd:manage", async (request, user, id) => {
  const input = await readJson(request, dischargeSchema);
  return NextResponse.json({ bill: await dischargeAdmission(request, user, id, input) }, { status: 201 });
});
