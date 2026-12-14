import { NextResponse } from "next/server";
import { takeAdvance } from "@/lib/admissions";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { readJson } from "@/lib/http";
import { collectPaymentSchema } from "@/lib/validation/bill";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("payments:collect", async (request, user, id) => {
  const payment = await readJson(request, collectPaymentSchema);
  return NextResponse.json(await takeAdvance(request, user, id, payment), { status: 201 });
});
