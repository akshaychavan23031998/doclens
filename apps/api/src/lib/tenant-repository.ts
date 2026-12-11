import type { TenantContext } from "./tenant-context.js";

export function tenantWhere(
  tenant: TenantContext,
): {
  ownerId: string;
} {
  return {
    ownerId: tenant.ownerId,
  };
}