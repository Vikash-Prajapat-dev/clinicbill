import { z } from "zod";
import { MAX_PAISE } from "@/lib/money";

const fields = {
  nameEn: z.string().trim().min(1).max(120),
  nameHi: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  ratePaise: z.number().int().min(0).max(MAX_PAISE),
  gstApplicable: z.boolean(),
  active: z.boolean(),
};

export const createServiceSchema = z.object({
  ...fields,
  gstApplicable: fields.gstApplicable.default(false),
  active: fields.active.default(true),
});

export const updateServiceSchema = z.object(fields).partial().extend({ id: z.string().min(1) });

export const importServicesSchema = z.object({ csv: z.string().max(512_000), dryRun: z.boolean() });
