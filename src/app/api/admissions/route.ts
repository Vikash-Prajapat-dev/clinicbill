import { NextResponse } from "next/server";
import { admitPatient } from "@/lib/admissions";
import { withRole } from "@/lib/auth/api-guard";
import { readJson } from "@/lib/http";
import { admitSchema } from "@/lib/validation/admission";

export const dynamic = "force-dynamic";

export const POST = withRole("ipd:manage", async (request, user) => {
  const input = await readJson(request, admitSchema);
  return NextResponse.json({ admission: await admitPatient(request, user, input) }, { status: 201 });
});
