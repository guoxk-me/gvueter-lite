import type { AccountSession } from '../api/auth/contracts';

export type RoutePermission =
  | { readonly superAdminOnly: true }
  | { readonly action: string; readonly subject: string };

export function hasRoutePermission(
  account: AccountSession | null,
  requirement?: RoutePermission,
): boolean {
  if (!requirement) return true;
  if (!account) return false;
  if (account.user.isSuperAdmin) return true;
  if ('superAdminOnly' in requirement) return false;
  return account.user.permissions.some(
    (grant) => grant.action === requirement.action && grant.subject === requirement.subject,
  );
}
