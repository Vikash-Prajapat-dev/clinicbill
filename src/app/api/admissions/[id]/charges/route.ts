import { NextResponse } from "next/server";
import { addCharge, removeCharge } from "@/lib/admissions";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { readJson } from "@/lib/http";
import { addChargeSchema, removeChargeSchema } from "@/lib/validation/admission";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("ipd:manage", async (request, user, id) => {
  const input = await readJson(request, addChargeSchema);
  return NextResponse.json({ charge: await addCharge(request, user, id, input) }, { status: 201 });
});

/** Removes a charge added by mistake. The row is kept and marked. */
export const PATCH = withRoleOnId("ipd:manage", async (request, user, id) => {
  const { chargeId } = await readJson(request, removeChargeSchema);
  await removeCharge(request, user, id, chargeId);
  return NextResponse.json({ ok: true });
});
