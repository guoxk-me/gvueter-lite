import type { AccountSession } from '../api/auth/contracts';
import { createAppAbility, type AppAbility, type AppAction, type AppSubject } from './ability';

export type RoutePermission =
  | { readonly superAdminOnly: true }
  | { readonly action: AppAction; readonly subject: AppSubject };

export function hasRoutePermission(
  account: AccountSession | null,
  requirement?: RoutePermission,
  cachedAbility?: AppAbility,
): boolean {
  if (!requirement) return true;
  if (!account) return false;
  if (account.user.isSuperAdmin) return true;
  if ('superAdminOnly' in requirement) return false;
  // AI modified: navigation checks share the session ability until the account changes.
  const ability = cachedAbility ?? createAppAbility(account);
  return ability.can(requirement.action, requirement.subject);
}
