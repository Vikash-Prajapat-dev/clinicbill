import { z } from "zod";

const percent = z.number().int().min(0).max(100);
const discountLimits = z.object({ CLERK: percent, ADMIN: percent });

export type DiscountLimits = z.infer<typeof discountLimits>;

/** Used until an admin saves their own limits. */
export const DEFAULT_DISCOUNT_LIMITS: DiscountLimits = { CLERK: 10, ADMIN: 100 };

export function readDiscountLimits(settings: unknown): DiscountLimits {
  const parsed = z.object({ discountLimitPercent: discountLimits }).safeParse(settings);
  return parsed.success ? parsed.data.discountLimitPercent : DEFAULT_DISCOUNT_LIMITS;
}

const optionalText = <T extends z.ZodType<string>>(schema: T) => z.union([z.literal(""), schema]);

export const hospitalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(300),
  phone: z.string().trim().min(1).max(40),
  registrationNo: z.string().trim().min(1).max(60),
  gstin: optionalText(z.string().trim().regex(/^[0-9A-Z]{15}$/, "GSTIN is 15 capital letters and digits")),
  logoUrl: optionalText(z.url({ protocol: /^https?$/ }).max(500)),
  billFooter: z.string().trim().max(500),
  discountLimitPercent: discountLimits,
});
