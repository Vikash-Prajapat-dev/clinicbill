import { NextResponse } from "next/server";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { refundExcess } from "@/lib/bills";
import { readJson } from "@/lib/http";
import { refundSchema } from "@/lib/validation/admission";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("refunds:create", async (request, user, id) => {
  const refund = await readJson(request, refundSchema);
  return NextResponse.json(await refundExcess(request, user, id, refund), { status: 201 });
});
