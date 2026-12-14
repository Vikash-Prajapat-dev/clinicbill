/** Every write for a hospital stay. Each runs in one transaction with its audit entry. */
import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/current-user";
import { computeBill, type Discount } from "@/lib/billing";
import { authoriseDiscount, TRANSACTION, writeOverrideAudit } from "@/lib/bills";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { ROOM_CATEGORY, settle, stayDays, stayLines } from "@/lib/ipd";
import { nextBillNo } from "@/lib/sequences";
import type { AdmitInput, DischargeInput } from "@/lib/validation/admission";
import type { collectPaymentSchema } from "@/lib/validation/bill";

type Payment = z.infer<typeof collectPaymentSchema>;

const MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

const WITH_ACCOUNT = {
  charges: { where: { removedAt: null }, orderBy: { at: "asc" } },
  bills: { where: { kind: "IPD_FINAL", status: "ACTIVE" }, select: { id: true } },
  payments: { select: { kind: true, amountPaise: true } },
} satisfies Prisma.AdmissionInclude;

async function findAdmission(client: Prisma.TransactionClient, id: string) {
  const admission = await client.admission.findUnique({ where: { id }, include: WITH_ACCOUNT });
  if (!admission) throw new ApiError(404, "NOT_FOUND", "Admission not found");
  return admission;
}

/** Holds the admission until commit, so a charge cannot be added while the final bill is made. */
async function lockAdmission(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "admissions" WHERE "id" = ${id} FOR UPDATE`;
  return findAdmission(tx, id);
}

function assertNoFinalBill(admission: { bills: unknown[] }) {
  if (admission.bills.length > 0) throw new ApiError(409, "BILL_ALREADY_ISSUED", "The final bill has been made");
}

function assertStillAdmitted(admission: { status: string }) {
  if (admission.status !== "ADMITTED") throw new ApiError(409, "NOT_ADMITTED", "The patient has been discharged");
}

const unavailable = () => new ApiError(409, "SERVICE_UNAVAILABLE", "A service is no longer on the rate list");

function admissionTime(input: string | undefined, now: Date): Date {
  if (!input) return now;
  const at = new Date(input);
  const age = now.getTime() - at.getTime();
  if (age < -CLOCK_SKEW_MS || age > MAX_BACKDATE_MS) {
    throw new ApiError(400, "VALIDATION_ERROR", "Admission time must be within the last 30 days");
  }
  return at;
}

export async function admitPatient(request: Request, user: CurrentUser, input: AdmitInput) {
  const admittedAt = admissionTime(input.admittedAt, new Date());
  const serviceIds = [input.roomServiceId, ...(input.nursingServiceId ? [input.nursingServiceId] : [])];

  const [patient, doctor, services] = await Promise.all([
    db.patient.findUnique({ where: { id: input.patientId }, select: { id: true } }),
    input.doctorId
      ? db.user.findFirst({ where: { id: input.doctorId, role: "DOCTOR", active: true }, select: { id: true } })
      : null,
    db.service.findMany({ where: { id: { in: serviceIds }, active: true } }),
  ]);
  if (!patient) throw new ApiError(404, "NOT_FOUND", "Patient not found");
  if (input.doctorId && !doctor) throw new ApiError(400, "VALIDATION_ERROR", "Unknown doctor");

  const daily = (id: string) => {
    const service = services.find((s) => s.id === id && s.category === ROOM_CATEGORY);
    if (!service) throw unavailable();
    return service;
  };
  const room = daily(input.roomServiceId);
  const nursing = input.nursingServiceId ? daily(input.nursingServiceId) : null;

  return db.$transaction(async (tx) => {
    // The database has matching unique indexes, so a race still cannot get past these.
    const admitted = { status: "ADMITTED" as const };
    if (await tx.admission.findFirst({ where: { ...admitted, patientId: patient.id }, select: { id: true } })) {
      throw new ApiError(409, "ALREADY_ADMITTED", "This patient is already admitted");
    }
    const bed = { equals: input.bedLabel, mode: "insensitive" as const };
    if (await tx.admission.findFirst({ where: { ...admitted, bedLabel: bed }, select: { id: true } })) {
      throw new ApiError(409, "BED_OCCUPIED", "Another patient is in that bed");
    }

    const admission = await tx.admission.create({
      data: {
        patientId: patient.id,
        doctorId: doctor?.id ?? null,
        bedLabel: input.bedLabel,
        admittedAt,
        roomServiceId: room.id,
        wardType: room.nameEn,
        wardTypeHi: room.nameHi,
        roomRatePaise: room.ratePaise,
        nursingServiceId: nursing?.id ?? null,
        nursingName: nursing?.nameEn ?? null,
        nursingNameHi: nursing?.nameHi ?? null,
        nursingRatePaise: nursing?.ratePaise ?? null,
      },
      select: { id: true },
    });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "ADMISSION_CREATE",
      entity: "Admission",
      entityId: admission.id,
      meta: {
        bedLabel: input.bedLabel,
        admittedAt: admittedAt.toISOString(),
        roomRatePaise: room.ratePaise,
        nursingRatePaise: nursing?.ratePaise ?? null,
      },
    });
    return admission;
  }, TRANSACTION);
}

export async function addCharge(
  request: Request,
  user: CurrentUser,
  admissionId: string,
  input: { serviceId: string; qty: number },
) {
  const [service] = await db.service.findMany({ where: { id: { in: [input.serviceId] }, active: true } });

  return db.$transaction(async (tx) => {
    assertNoFinalBill(await lockAdmission(tx, admissionId));
    if (!service) throw unavailable();

    const { id: serviceId, nameEn: name, nameHi, category, ratePaise } = service;
    const data = { admissionId, serviceId, name, nameHi, category, ratePaise, qty: input.qty };
    const charge = await tx.admissionCharge.create({ data: { ...data, addedById: user.id }, select: { id: true } });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "CHARGE_ADD",
      entity: "Admission",
      entityId: admissionId,
      meta: { chargeId: charge.id, name, ratePaise, qty: input.qty },
    });
    return charge;
  }, TRANSACTION);
}

export async function removeCharge(request: Request, user: CurrentUser, admissionId: string, chargeId: string) {
  return db.$transaction(async (tx) => {
    assertNoFinalBill(await lockAdmission(tx, admissionId));

    const { count } = await tx.admissionCharge.updateMany({
      where: { id: chargeId, admissionId, removedAt: null },
      data: { removedAt: new Date(), removedById: user.id },
    });
    if (count === 0) throw new ApiError(404, "NOT_FOUND", "Charge not found");
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "CHARGE_REMOVE",
      entity: "Admission",
      entityId: admissionId,
      meta: { chargeId },
    });
  }, TRANSACTION);
}

export async function takeAdvance(request: Request, user: CurrentUser, admissionId: string, payment: Payment) {
  return db.$transaction(async (tx) => {
    assertStillAdmitted(await lockAdmission(tx, admissionId));

    const created = await tx.payment.create({
      data: { ...payment, admissionId, kind: "ADVANCE", receivedById: user.id },
      select: { id: true },
    });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "ADVANCE_CREATE",
      entity: "Admission",
      entityId: admissionId,
      meta: { paymentId: created.id, ...payment },
    });
    return { paymentId: created.id };
  }, TRANSACTION);
}

type Account = Awaited<ReturnType<typeof findAdmission>>;

/** The bill as it stands at `until`. A bad discount becomes a 400. */
function priceStay(admission: Account, until: Date, discount?: Discount) {
  const lines = stayLines(admission, admission.charges, stayDays(admission.admittedAt, until));
  try {
    return { lines, ...computeBill(lines, discount) };
  } catch (error) {
    if (error instanceof RangeError) throw new ApiError(400, "VALIDATION_ERROR", error.message);
    throw error;
  }
}

async function createStayBill(
  tx: Prisma.TransactionClient,
  admission: Account,
  priced: ReturnType<typeof priceStay>,
  bill: { kind: "IPD_INTERIM" | "IPD_FINAL"; createdById: string; createdAt: Date },
) {
  const { lines, amounts, subtotalPaise, discountPaise, totalPaise } = priced;
  const { fy, billNo } = await nextBillNo(tx, bill.createdAt);
  return tx.bill.create({
    data: {
      ...bill,
      billNo,
      fy,
      patientId: admission.patientId,
      admissionId: admission.id,
      doctorId: admission.doctorId,
      subtotalPaise,
      discountPaise,
      totalPaise,
      items: { create: lines.map((line, i) => ({ ...line, amountPaise: amounts[i]! })) },
    },
    select: { id: true, billNo: true },
  });
}

/** A numbered snapshot of the stay so far. It takes no money; that is held as advances. */
export async function createInterimBill(request: Request, user: CurrentUser, admissionId: string) {
  return db.$transaction(async (tx) => {
    const admission = await lockAdmission(tx, admissionId);
    assertStillAdmitted(admission);

    const now = new Date();
    const priced = priceStay(admission, now);
    const bill = await createStayBill(tx, admission, priced, {
      kind: "IPD_INTERIM",
      createdById: user.id,
      createdAt: now,
    });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "BILL_CREATE",
      entity: "Bill",
      entityId: bill.id,
      meta: { billNo: bill.billNo, kind: "IPD_INTERIM", totalPaise: priced.totalPaise },
    });
    return bill;
  }, TRANSACTION);
}

export async function dischargeAdmission(
  request: Request,
  user: CurrentUser,
  admissionId: string,
  input: DischargeInput,
) {
  // Priced once outside the lock, because checking an admin's password is slow.
  const preview = await findAdmission(db, admissionId);
  assertNoFinalBill(preview);
  const quoted = priceStay(preview, preview.dischargedAt ?? new Date(), input.discount);
  if (quoted.totalPaise !== input.expectedTotalPaise) {
    throw new ApiError(409, "TOTAL_CHANGED", "The bill has changed. Check the total and try again");
  }
  const approvedById = await authoriseDiscount(user, quoted.subtotalPaise, quoted.discountPaise, input.override);

  return db.$transaction(async (tx) => {
    const admission = await lockAdmission(tx, admissionId);
    assertNoFinalBill(admission);

    const now = new Date();
    // A final bill issued again after a cancellation must not add days.
    const dischargedAt = admission.dischargedAt ?? now;
    const priced = priceStay(admission, dischargedAt, input.discount);
    const { subtotalPaise, discountPaise, totalPaise } = priced;
    if (subtotalPaise !== quoted.subtotalPaise || totalPaise !== quoted.totalPaise) {
      throw new ApiError(409, "TOTAL_CHANGED", "The bill has changed. Check the total and try again");
    }
    const { duePaise } = settle(totalPaise, admission.payments);
    if (input.payment && input.payment.amountPaise > duePaise) {
      throw new ApiError(409, "OVERPAYMENT", "Payment is more than the amount due");
    }

    const bill = await createStayBill(tx, admission, priced, {
      kind: "IPD_FINAL",
      createdById: user.id,
      createdAt: now,
    });
    // Advances, and any money left by a cancelled final bill, now count against this one.
    await tx.payment.updateMany({ where: { admissionId, billId: null }, data: { billId: bill.id } });
    if (input.payment) {
      await tx.payment.create({
        data: { ...input.payment, billId: bill.id, admissionId, kind: "PAYMENT", receivedById: user.id, at: now },
      });
    }
    await tx.admission.update({ where: { id: admissionId }, data: { status: "DISCHARGED", dischargedAt } });

    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "DISCHARGE",
      entity: "Admission",
      entityId: admissionId,
      meta: { dischargedAt: dischargedAt.toISOString(), billNo: bill.billNo },
    });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "BILL_CREATE",
      entity: "Bill",
      entityId: bill.id,
      meta: {
        billNo: bill.billNo,
        kind: "IPD_FINAL",
        subtotalPaise,
        discountPaise,
        totalPaise,
        payment: input.payment ?? null,
      },
    });
    if (approvedById) {
      await writeOverrideAudit(tx, request, approvedById, bill, { discountPaise, subtotalPaise, clerkId: user.id });
    }
    return bill;
  }, TRANSACTION);
}
