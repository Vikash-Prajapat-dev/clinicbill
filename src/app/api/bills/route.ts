import { NextResponse } from "next/server";
import { withRole } from "@/lib/auth/api-guard";
import { createBill } from "@/lib/bills";
import { readJson } from "@/lib/http";
import { createBillSchema } from "@/lib/validation/bill";

export const dynamic = "force-dynamic";

export const POST = withRole("bills:create", async (request, user) => {
  const input = await readJson(request, createBillSchema);
  return NextResponse.json({ bill: await createBill(request, user, input) }, { status: 201 });
});
