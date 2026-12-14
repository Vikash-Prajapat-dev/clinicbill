import { z } from "zod";
import { mobileNumber } from "./user";

/** Bump when the consent notice wording changes; it is stored with each registration. */
export const CONSENT_VERSION = "1";

export const createPatientSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: mobileNumber,
  age: z.number().int().min(0).max(130),
  sex: z.enum(["MALE", "FEMALE", "OTHER"]),
  address: z.string().trim().max(200).optional(),
  consent: z.literal(true, "The patient must be told how their details are used"),
});

export const patientQuerySchema = z.string().trim().min(3, "Type at least 3 characters").max(20);
