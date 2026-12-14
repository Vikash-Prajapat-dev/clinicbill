import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { assertNotDemo, withRole } from "@/lib/auth/api-guard";
import { db } from "@/lib/db";
import { readJson } from "@/lib/http";
import { hospitalSchema, readDiscountLimits } from "@/lib/validation/settings";

export const dynamic = "force-dynamic";

export const GET = withRole("settings:manage", async () => {
  const hospital = await db.hospital.findFirst();
  return NextResponse.json({
    hospital: hospital && { ...hospital, discountLimitPercent: readDiscountLimits(hospital.settings) },
  });
});

export const PATCH = withRole("settings:manage", async (request, user) => {
  assertNotDemo();
  const { discountLimitPercent, gstin, logoUrl, ...fields } = await readJson(request, hospitalSchema);

  await db.$transaction(async (tx) => {
    const current = await tx.hospital.findFirst();
    const settings = { ...((current?.settings as object | undefined) ?? {}), discountLimitPercent };
    const data = { ...fields, gstin: gstin || null, logoUrl: logoUrl || null, settings };

    // A fresh install has no hospital row yet.
    const saved = current
      ? await tx.hospital.update({ where: { id: current.id }, data })
      : await tx.hospital.create({ data });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "SETTINGS_UPDATE",
      entity: "Hospital",
      entityId: saved.id,
      meta: { before: current && readDiscountLimits(current.settings), after: discountLimitPercent },
    });
  });
  return NextResponse.json({ ok: true });
});
