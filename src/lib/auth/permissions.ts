import type { Role } from "@prisma/client";

export const ALL_ROLES = ["ADMIN", "CLERK", "ACCOUNTS", "DOCTOR"] as const satisfies readonly Role[];

/** The single source of truth for who may do what. Pages, menus and API routes all read it. */
export const PERMISSIONS = {
  "services:read": ALL_ROLES,
  "services:write": ["ADMIN"],
  "users:manage": ["ADMIN"],
  "settings:manage": ["ADMIN"],
  "account:password": ALL_ROLES,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
