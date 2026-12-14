import { NextResponse } from "next/server";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { collectPayment } from "@/lib/bills";
import { readJson } from "@/lib/http";
import { collectPaymentSchema } from "@/lib/validation/bill";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("payments:collect", async (request, user, id) => {
  const payment = await readJson(request, collectPaymentSchema);
  return NextResponse.json(await collectPayment(request, user, id, payment), { status: 201 });
});
