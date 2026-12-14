/** Every bill and payment write. Each runs in one transaction with its audit entry. */
import type { PaymentMode, Prisma } from "@prisma/client";
import type { z } from "zod";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/current-user";
import { verifyPassword } from "@/lib/auth/password";
import { AttemptLimiter } from "@/lib/auth/rate-limit";
import { balancePaise, canCancelBill, checkDiscount, computeBill, netPaidPaise } from "@/lib/billing";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { settle } from "@/lib/ipd";
import { nextBillNo } from "@/lib/sequences";
import type { collectPaymentSchema, CreateBillInput } from "@/lib/validation/bill";
import { readDiscountLimits } from "@/lib/validation/settings";

// A busy counter queues on the bill-number lock, so wait longer than Prisma's defaults.
export const TRANSACTION = { maxWait: 10_000, timeout: 15_000 };

// Counted per signed-in clerk, so wrong guesses never lock the admin out of signing in.
const overrideLimiter = new AttemptLimiter();

async function approvingAdmin(userId: string, override: CreateBillInput["override"]) {
  if (!override) throw new ApiError(403, "OVERRIDE_REQUIRED", "An admin must approve this discount");
  if (overrideLimiter.isBlocked(userId)) throw new ApiError(429, "RATE_LIMITED", "Too many attempts");

  const admin = await db.user.findUnique({ where: { phone: override.phone.trim() } });
  const matches = admin ? await verifyPassword(override.password, admin.passwordHash) : false;
  if (!admin?.active || admin.role !== "ADMIN" || !matches) {
    overrideLimiter.recordFailure(userId);
    throw new ApiError(403, "OVERRIDE_REFUSED", "That admin sign-in is not correct");
  }
  overrideLimiter.reset(userId);
  return admin.id;
}

/** The discount rules for every bill. Returns the approving admin's id if one was needed. */
export async function authoriseDiscount(
  user: CurrentUser,
  subtotalPaise: number,
  discountPaise: number,
  override: CreateBillInput["override"],
): Promise<string | null> {
  if (user.role !== "ADMIN" && user.role !== "CLERK") throw new ApiError(403, "FORBIDDEN", "Your role cannot bill");

  const hospital = await db.hospital.findFirst({ select: { settings: true } });
  const decision = checkDiscount(user.role, subtotalPaise, discountPaise, readDiscountLimits(hospital?.settings));
  if (decision === "TOO_HIGH") throw new ApiError(403, "DISCOUNT_TOO_HIGH", "Discount is above the allowed limit");
  return decision === "NEEDS_OVERRIDE" ? approvingAdmin(user.id, override) : null;
}

export async function writeOverrideAudit(
  tx: Prisma.TransactionClient,
  request: Request,
  approvedById: string,
  bill: { id: string; billNo: string },
  meta: { discountPaise: number; subtotalPaise: number; clerkId: string },
) {
  await writeAudit(tx, request, {
    actorUserId: approvedById,
    action: "DISCOUNT_OVERRIDE",
    entity: "Bill",
    entityId: bill.id,
    meta: { billNo: bill.billNo, ...meta },
  });
}

export async function createBill(request: Request, user: CurrentUser, input: CreateBillInput) {
  if (user.role !== "ADMIN" && user.role !== "CLERK") throw new ApiError(403, "FORBIDDEN", "Your role cannot bill");

  const [patient, doctor, services] = await Promise.all([
    db.patient.findUnique({ where: { id: input.patientId }, select: { id: true } }),
    input.doctorId
      ? db.user.findFirst({ where: { id: input.doctorId, role: "DOCTOR", active: true }, select: { id: true } })
      : null,
    db.service.findMany({ where: { id: { in: input.items.map((i) => i.serviceId) }, active: true } }),
  ]);
  if (!patient) throw new ApiError(404, "NOT_FOUND", "Patient not found");
  if (input.doctorId && !doctor) throw new ApiError(400, "VALIDATION_ERROR", "Unknown doctor");

  // Name, category and rate come from the rate list, never from the browser.
  const byId = new Map(services.map((s) => [s.id, s]));
  const lines = input.items.map(({ serviceId, qty }) => {
    const service = byId.get(serviceId);
    if (!service) throw new ApiError(409, "SERVICE_UNAVAILABLE", "A service is no longer on the rate list");
    const { nameEn: name, nameHi, category, ratePaise } = service;
    return { serviceId, qty, name, nameHi, category, ratePaise };
  });

  let totals: ReturnType<typeof computeBill>;
  try {
    totals = computeBill(lines, input.discount);
  } catch (error) {
    if (error instanceof RangeError) throw new ApiError(400, "VALIDATION_ERROR", error.message);
    throw error;
  }
  const { amounts, subtotalPaise, discountPaise, totalPaise } = totals;

  if (totalPaise !== input.expectedTotalPaise) {
    throw new ApiError(409, "TOTAL_CHANGED", "Rates have changed. Check the total and try again");
  }
  if (input.payments.reduce((sum, p) => sum + p.amountPaise, 0) > totalPaise) {
    throw new ApiError(409, "OVERPAYMENT", "Payment is more than the bill total");
  }

  const approvedById = await authoriseDiscount(user, subtotalPaise, discountPaise, input.override);

  return db.$transaction(async (tx) => {
    const now = new Date();
    const { fy, billNo } = await nextBillNo(tx, now);
    const bill = await tx.bill.create({
      data: {
        billNo,
        fy,
        kind: "OPD",
        patientId: patient.id,
        doctorId: doctor?.id ?? null,
        subtotalPaise,
        discountPaise,
        totalPaise,
        createdById: user.id,
        createdAt: now,
        items: { create: lines.map((line, i) => ({ ...line, amountPaise: amounts[i]! })) },
        payments: {
          create: input.payments.map((p) => ({ ...p, kind: "PAYMENT" as const, receivedById: user.id, at: now })),
        },
      },
      select: { id: true, billNo: true },
    });

    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "BILL_CREATE",
      entity: "Bill",
      entityId: bill.id,
      meta: { billNo, subtotalPaise, discountPaise, totalPaise, payments: input.payments },
    });
    if (approvedById) {
      await writeOverrideAudit(tx, request, approvedById, bill, { discountPaise, subtotalPaise, clerkId: user.id });
    }
    return bill;
  }, TRANSACTION);
}

/** Holds the bill row until commit, so two counters cannot collect or cancel at the same moment. */
async function lockBill(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "bills" WHERE "id" = ${id} FOR UPDATE`;
  const bill = await tx.bill.findUnique({ where: { id }, include: { payments: true } });
  if (!bill) throw new ApiError(404, "NOT_FOUND", "Bill not found");
  return bill;
}

export async function cancelBill(request: Request, user: CurrentUser, id: string, reason: string) {
  return db.$transaction(async (tx) => {
    const bill = await lockBill(tx, id);
    if (bill.status === "CANCELLED") throw new ApiError(409, "ALREADY_CANCELLED", "This bill is already cancelled");
    if (!canCancelBill(user, bill, new Date())) {
      throw new ApiError(403, "FORBIDDEN", "Clerks can cancel only their own bills, on the same day");
    }

    // A stay's money stays on the admission, ready to adjust against the bill issued again.
    const releases = bill.kind === "IPD_FINAL";
    if (releases) await tx.payment.updateMany({ where: { billId: id }, data: { billId: null } });

    // Money already taken goes back the way it came, so the day's cash stays right.
    const refunds = [...new Set((releases ? [] : bill.payments).map((p) => p.mode))]
      .map((mode: PaymentMode) => ({ mode, amountPaise: netPaidPaise(bill.payments.filter((p) => p.mode === mode)) }))
      .filter((refund) => refund.amountPaise > 0);
    for (const refund of refunds) {
      await tx.payment.create({ data: { ...refund, billId: id, kind: "REFUND", receivedById: user.id } });
    }
    const refundedPaise = refunds.reduce((sum, r) => sum + r.amountPaise, 0);

    await tx.bill.update({ where: { id }, data: { status: "CANCELLED", cancelReason: reason, cancelledAt: new Date() } });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "BILL_CANCEL",
      entity: "Bill",
      entityId: id,
      meta: { billNo: bill.billNo, reason, refunds, released: releases ? bill.payments.map((p) => p.id) : [] },
    });
    return { refundedPaise };
  }, TRANSACTION);
}

export async function collectPayment(
  request: Request,
  user: CurrentUser,
  id: string,
  payment: z.infer<typeof collectPaymentSchema>,
) {
  return db.$transaction(async (tx) => {
    const bill = await lockBill(tx, id);
    if (bill.status === "CANCELLED") throw new ApiError(409, "ALREADY_CANCELLED", "This bill is cancelled");
    if (bill.kind === "IPD_INTERIM") {
      throw new ApiError(409, "INTERIM_NO_PAYMENT", "Take an advance on the admission instead");
    }

    const balance = balancePaise(bill.totalPaise, bill.payments);
    if (payment.amountPaise > balance) throw new ApiError(409, "OVERPAYMENT", "Payment is more than the balance due");

    const { admissionId } = bill;
    await tx.payment.create({ data: { ...payment, billId: id, admissionId, kind: "PAYMENT", receivedById: user.id } });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "PAYMENT_CREATE",
      entity: "Bill",
      entityId: id,
      meta: { billNo: bill.billNo, ...payment },
    });
    return { balancePaise: balance - payment.amountPaise };
  }, TRANSACTION);
}

/** Gives back exactly what is held above the bill, such as an unused advance. */
export async function refundExcess(
  request: Request,
  user: CurrentUser,
  id: string,
  refund: Pick<z.infer<typeof collectPaymentSchema>, "mode" | "ref">,
) {
  return db.$transaction(async (tx) => {
    const bill = await lockBill(tx, id);
    if (bill.status === "CANCELLED") throw new ApiError(409, "ALREADY_CANCELLED", "This bill is cancelled");

    const { refundPaise: amountPaise } = settle(bill.totalPaise, bill.payments);
    if (amountPaise === 0) throw new ApiError(409, "NOTHING_TO_REFUND", "Nothing is owed back on this bill");

    const { admissionId } = bill;
    const created = await tx.payment.create({
      data: { ...refund, amountPaise, billId: id, admissionId, kind: "REFUND", receivedById: user.id },
      select: { id: true },
    });
    await writeAudit(tx, request, {
      actorUserId: user.id,
      action: "REFUND_CREATE",
      entity: "Bill",
      entityId: id,
      meta: { billNo: bill.billNo, paymentId: created.id, amountPaise, mode: refund.mode },
    });
    return { paymentId: created.id, amountPaise };
  }, TRANSACTION);
}
