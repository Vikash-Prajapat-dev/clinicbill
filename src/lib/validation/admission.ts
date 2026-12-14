import { z } from "zod";
import { MAX_QTY } from "@/lib/billing";
import { MAX_PAISE } from "@/lib/money";
import { collectPaymentSchema, createBillSchema } from "./bill";

const id = z.string().min(1).max(40);

export const admitSchema = z.object({
  patientId: id,
  bedLabel: z.string().trim().min(1).max(20),
  roomServiceId: id,
  nursingServiceId: id.optional(),
  doctorId: id.optional(),
  /** Blank means now. A patient admitted at night may be entered the next morning. */
  admittedAt: z.iso.datetime({ offset: true }).optional(),
});
export type AdmitInput = z.infer<typeof admitSchema>;

export const addChargeSchema = z.object({ serviceId: id, qty: z.number().int().min(1).max(MAX_QTY) });
export const removeChargeSchema = z.object({ chargeId: id });

export const dischargeSchema = z.object({
  discount: createBillSchema.shape.discount,
  override: createBillSchema.shape.override,
  /** Money taken at the desk on discharge, on top of the advances. */
  payment: collectPaymentSchema.optional(),
  /** The total shown to the clerk, so a charge added meanwhile cannot slip in unseen. */
  expectedTotalPaise: z.number().int().min(0).max(MAX_PAISE),
});
export type DischargeInput = z.infer<typeof dischargeSchema>;

export const refundSchema = collectPaymentSchema.pick({ mode: true, ref: true });
