import { describe, expect, it } from 'vite-plus/test';
import type { AccountSession } from '../api/auth/contracts';
import { createAppAbility } from './ability';
import { hasRoutePermission } from './permissions';

function makeAccount(overrides: Partial<AccountSession['user']> = {}): AccountSession {
  return {
    authContext: 'ctx-test',
    expiresAt: Date.now() + 60_000,
    mustChangePassword: false,
    user: {
      id: 'user-1',
      username: 'tester',
      displayName: 'Tester',
      email: null,
      roleId: 'role-1',
      roleCode: 'operator',
      roleName: 'Operator',
      isSuperAdmin: false,
      permissions: [],
      ...overrides,
    },
  };
}

describe('Frontend CASL ability & route permissions', () => {
  it('grants super admin full manage:all access', () => {
    const account = makeAccount({ isSuperAdmin: true, roleCode: 'super_admin' });
    const ability = createAppAbility(account);
    expect(ability.can('manage', 'all')).toBe(true);
    expect(ability.can('delete', 'Department')).toBe(true);
    expect(hasRoutePermission(account, { superAdminOnly: true })).toBe(true);
    expect(hasRoutePermission(account, { action: 'read', subject: 'Department' })).toBe(true);
  });

  it('evaluates CASL manage wildcard on specific subject', () => {
    const account = makeAccount({
      permissions: [{ action: 'manage', subject: 'Department' }],
    });
    const ability = createAppAbility(account);
    expect(ability.can('read', 'Department')).toBe(true);
    expect(ability.can('create', 'Department')).toBe(true);
    expect(ability.can('delete', 'Department')).toBe(true);
    expect(ability.can('manage', 'Dict')).toBe(false);
    expect(hasRoutePermission(account, { action: 'read', subject: 'Department' })).toBe(true);
    expect(hasRoutePermission(account, { action: 'manage', subject: 'Dict' })).toBe(false);
    expect(hasRoutePermission(account, { superAdminOnly: true })).toBe(false);
  });

  it('denies anonymous users for protected routes', () => {
    expect(hasRoutePermission(null, { action: 'read', subject: 'Components' })).toBe(false);
    expect(hasRoutePermission(null)).toBe(true);
  });
});
