import type { Role } from "@prisma/client";

export const ALL_ROLES = ["ADMIN", "CLERK", "ACCOUNTS", "DOCTOR"] as const satisfies readonly Role[];

/** The single source of truth for who may do what. Pages, menus and API routes all read it. */
export const PERMISSIONS = {
  "services:read": ALL_ROLES,
  "services:write": ["ADMIN"],
  "users:manage": ["ADMIN"],
  "settings:manage": ["ADMIN"],
  "account:password": ALL_ROLES,
  "patients:manage": ["ADMIN", "CLERK"],
  "bills:read": ["ADMIN", "CLERK", "ACCOUNTS"],
  "bills:create": ["ADMIN", "CLERK"],
  /** Clerks are further limited to their own bills on the same day (canCancelBill). */
  "bills:cancel": ["ADMIN", "CLERK"],
  /** As the spec's API table has it: admins take money on new bills, not against dues. */
  "payments:collect": ["CLERK", "ACCOUNTS"],
  "ipd:read": ["ADMIN", "CLERK", "ACCOUNTS"],
  /** Admit, add charges, interim bill, discharge. */
  "ipd:manage": ["ADMIN", "CLERK"],
  /** The spec gives refunds to the cashier or accountant. */
  "refunds:create": ["ADMIN", "ACCOUNTS"],
  /** Collection reports and accountant exports. */
  "reports:read": ["ADMIN", "ACCOUNTS"],
  "day:close": ["ADMIN", "ACCOUNTS"],
  "audit:read": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
