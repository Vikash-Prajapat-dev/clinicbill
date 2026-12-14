import { isDemo } from "@/lib/demo";
import { ApiError, errorResponse } from "@/lib/http";
import { getCurrentUser, type CurrentUser } from "./current-user";
import { can, type Permission } from "./permissions";

const SAFE_METHODS = new Set(["GET", "HEAD"]);

/** Browsers send Origin on writes. Another app on the same PC must not use our cookie. */
function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (SAFE_METHODS.has(request.method) || !origin) return;

  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!URL.canParse(origin) || new URL(origin).host !== host) {
    throw new ApiError(403, "FORBIDDEN", "Cross-site request refused");
  }
}

/** Everyone shares the demo logins, so one visitor must not be able to lock the rest out. */
export function assertNotDemo(): void {
  if (isDemo()) throw new ApiError(403, "DEMO_LOCKED", "This cannot be changed on the demo");
}

/** `withRole` for routes under `[id]`. */
export function withRoleOnId(
  permission: Permission,
  handler: (request: Request, user: CurrentUser, id: string) => Promise<Response>,
) {
  return async (request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> => {
    const { id } = await context.params;
    return withRole(permission, (req, user) => handler(req, user, id))(request);
  };
}

/** Every API route (except health and sign-in) is built with this or `withRoleOnId`. */
export function withRole(
  permission: Permission,
  handler: (request: Request, user: CurrentUser) => Promise<Response>,
) {
  return async (request: Request): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const user = await getCurrentUser();
      if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in");
      if (!can(user.role, permission)) throw new ApiError(403, "FORBIDDEN", "Your role cannot do this");
      return await handler(request, user);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
