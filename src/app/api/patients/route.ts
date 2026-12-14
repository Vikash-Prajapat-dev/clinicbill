import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { withRole } from "@/lib/auth/api-guard";
import { db } from "@/lib/db";
import { readJson } from "@/lib/http";
import { nextUhid } from "@/lib/sequences";
import { CONSENT_VERSION, createPatientSchema, patientQuerySchema } from "@/lib/validation/patient";

export const dynamic = "force-dynamic";

const SUMMARY = { id: true, uhid: true, name: true, phone: true, age: true, sex: true } as const;

/** Search by the start of a mobile number or a UHID. */
export const GET = withRole("patients:manage", async (request) => {
  const q = patientQuerySchema.parse(new URL(request.url).searchParams.get("q") ?? "");
  const patients = await db.patient.findMany({
    where: { anonymised: false, OR: [{ phone: { startsWith: q } }, { uhid: { startsWith: q.toUpperCase() } }] },
    select: SUMMARY,
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  return NextResponse.json({ patients });
});

export const POST = withRole("patients:manage", async (request, user) => {
  // The schema has already required consent; only its version and time are stored.
  const { name, phone, age, sex, address } = await readJson(request, createPatientSchema);
  const data = { name, phone, age, sex, address };

  const patient = await db.$transaction(async (tx) => {
    const created = await tx.patient.create({
      data: { ...data, uhid: await nextUhid(tx), consentVersion: CONSENT_VERSION, consentAt: new Date() },
      select: SUMMARY,
    });
    // No name or phone here: the audit log outlives the patient's anonymisation.
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "PATIENT_CREATE",
      entity: "Patient",
      entityId: created.id,
      meta: { uhid: created.uhid, consentVersion: CONSENT_VERSION },
    });
    return created;
  });
  return NextResponse.json({ patient }, { status: 201 });
});
