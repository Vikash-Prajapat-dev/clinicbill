import { z } from "zod";
import { MAX_QTY } from "@/lib/billing";
import { MAX_PAISE } from "@/lib/money";

const id = z.string().min(1).max(40);

const payment = z.object({
  mode: z.enum(["CASH", "UPI", "CARD", "INSURANCE"]),
  amountPaise: z.number().int().min(1).max(MAX_PAISE),
  ref: z.string().trim().max(60).optional(),
});

export const createBillSchema = z.object({
  patientId: id,
  doctorId: id.optional(),
  items: z
    .array(z.object({ serviceId: id, qty: z.number().int().min(1).max(MAX_QTY) }))
    .min(1)
    .max(100)
    .refine((items) => new Set(items.map((i) => i.serviceId)).size === items.length, "A service is listed twice"),
  discount: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("amount"), paise: z.number().int().min(0).max(MAX_PAISE) }),
      z.object({ type: z.literal("percent"), basisPoints: z.number().int().min(0).max(10_000) }),
    ])
    .optional(),
  /** An admin's sign-in, to approve a discount above the clerk's limit. */
  override: z.object({ phone: z.string().max(20), password: z.string().max(200) }).optional(),
  /** Empty for a credit bill. */
  payments: z.array(payment).max(4).default([]),
  /** The total shown to the clerk, so a rate changed meanwhile cannot charge a different amount. */
  expectedTotalPaise: z.number().int().min(0).max(MAX_PAISE),
});

export type CreateBillInput = z.infer<typeof createBillSchema>;

export const cancelBillSchema = z.object({ reason: z.string().trim().min(3, "Give a reason").max(300) });

export const collectPaymentSchema = payment;
