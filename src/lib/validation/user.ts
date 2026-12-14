import { z } from "zod";
import { ALL_ROLES } from "@/lib/auth/permissions";

export const mobileNumber = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number");
const phone = mobileNumber;
const name = z.string().trim().min(1).max(80);

// bcrypt ignores everything after 72 bytes, so refuse longer passwords.
export const newPassword = z
  .string()
  .min(8, "At least 8 characters")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Password is too long");

export const loginSchema = z.object({ phone, password: z.string().min(1).max(200) });

export const createUserSchema = z.object({ name, phone, password: newPassword, role: z.enum(ALL_ROLES) });

export const updateUserSchema = z.object({
  id: z.string().min(1),
  name: name.optional(),
  role: z.enum(ALL_ROLES).optional(),
  active: z.boolean().optional(),
  password: newPassword.optional(),
});

export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword });
