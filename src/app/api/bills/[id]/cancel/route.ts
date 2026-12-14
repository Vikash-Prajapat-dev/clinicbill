import { NextResponse } from "next/server";
import { withRoleOnId } from "@/lib/auth/api-guard";
import { cancelBill } from "@/lib/bills";
import { readJson } from "@/lib/http";
import { cancelBillSchema } from "@/lib/validation/bill";

export const dynamic = "force-dynamic";

export const POST = withRoleOnId("bills:cancel", async (request, user, id) => {
  const { reason } = await readJson(request, cancelBillSchema);
  return NextResponse.json(await cancelBill(request, user, id, reason));
});
