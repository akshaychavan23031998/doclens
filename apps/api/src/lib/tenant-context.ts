import type { AuthenticatedUser } from "../modules/auth/auth.types.js";

export interface TenantContext {
  ownerId: string;
}

export function createTenantContext(
  user: AuthenticatedUser,
): TenantContext {
  return {
    ownerId: user.id,
  };
}