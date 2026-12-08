import { shallowRef } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { createAppRouter } from './index';
import { installSessionNavigation, safeReturnPath } from './session-navigation';
import { createSession, type Session } from '../auth/session';

const resolver = createAppRouter(createMemoryHistory());
const sessions: Session[] = [];
afterEach(() => sessions.splice(0).forEach((session) => session.dispose()));

test.each([
  'https://evil.invalid',
  '//evil.invalid',
  '/\\evil.invalid',
  '/login?redirect=/login',
  '/session',
  '/missing',
  '/%2f%2fevil.invalid',
  ['/', '/contacts'],
  null,
])('rejects unsafe or unusable return target %s', (target) => {
  expect(safeReturnPath(target, resolver)).toBe('/');
});
test('safe return targets keep query and fragment', () => {
  expect(safeReturnPath('/system/departments?mode=first#details', resolver)).toBe(
    '/system/departments?mode=first#details',
  );
});
test('anonymous deep links keep their destination and authenticated login visits return there', async () => {
  const account = {
    authContext: 'test',
    expiresAt: Date.now() + 60_000,
    mustChangePassword: false,
    user: {
      id: 'test',
      username: 'test',
      displayName: '测试用户',
      email: null,
      roleId: 'role-super-admin',
      roleCode: 'super_admin',
      roleName: '预览账号',
      isSuperAdmin: true,
      permissions: [],
    },
  };
  let isLoggedIn = false;
  const restore = vi.fn(async () => (isLoggedIn ? account : null));
  const session = createSession({
    restore,
    login: async () => {
      isLoggedIn = true;
      return account;
    },
    logout: async () => undefined,
  });
  sessions.push(session);
  const router = createAppRouter(createMemoryHistory());
  const locked = shallowRef(false);
  installSessionNavigation(router, session, locked);
  await router.push('/system/departments?mode=first#details');
  expect(router.currentRoute.value.name).toBe('login');
  expect(router.currentRoute.value.query.redirect).toBe('/system/departments?mode=first#details');
  await session.login({ username: 'test', password: 'test', remember: false });
  restore.mockClear();
  await router.replace('/system/departments?mode=first#details');
  expect(restore).not.toHaveBeenCalled();
  await router.push('/');
  expect(restore).toHaveBeenCalledOnce();
  await router.push('/login?redirect=%2Fsystem%2Fdepartments%3Fmode%3Dfirst%23details');
  expect(router.currentRoute.value.fullPath).toBe('/system/departments?mode=first#details');
  locked.value = true;
  restore.mockClear();
  await router.push('/login?redirect=/profile');
  await router.push('/session');
  expect(router.currentRoute.value.fullPath).toBe('/system/departments?mode=first#details');
  expect(restore).not.toHaveBeenCalled();
});

test('mustChangePassword redirects authenticated users to /change-password until cleared', async () => {
  let mustChangePassword = true;
  const currentAccount = () => ({
    authContext: 'test-must-change',
    expiresAt: Date.now() + 60_000,
    mustChangePassword,
    user: {
      id: 'test',
      username: 'test',
      displayName: '测试用户',
      email: null,
      roleId: 'role-super-admin',
      roleCode: 'super_admin',
      roleName: '超级管理员',
      isSuperAdmin: true,
      permissions: [],
    },
  });
  const restore = vi.fn(async () => currentAccount());
  const session = createSession({
    restore,
    login: async () => currentAccount(),
    logout: async () => undefined,
    changePassword: async () => {
      mustChangePassword = false;
      return currentAccount();
    },
  });
  sessions.push(session);
  const router = createAppRouter(createMemoryHistory());
  installSessionNavigation(router, session);
  await router.push('/system/users');
  expect(router.currentRoute.value.name).toBe('change-password');
  expect(router.currentRoute.value.query.redirect).toBe('/system/users');
  restore.mockClear();
  await session.changePassword({ currentPassword: 'old', newPassword: 'NewPassword123' });
  await router.replace('/system/users');
  expect(router.currentRoute.value.name).toBe('users');
  expect(restore).not.toHaveBeenCalled();
});

test('non-super-admin users are redirected to /forbidden when visiting super-admin routes', async () => {
  const memberAccount = {
    authContext: 'member-session',
    expiresAt: Date.now() + 60_000,
    mustChangePassword: false,
    user: {
      id: 'member-1',
      username: 'member',
      displayName: '普通成员',
      email: null,
      roleId: 'role-member',
      roleCode: 'member',
      roleName: '普通成员',
      isSuperAdmin: false,
      permissions: [{ action: 'read', subject: 'Department' }],
    },
  };
  const session = createSession({
    restore: async () => memberAccount,
    login: async () => memberAccount,
    logout: async () => undefined,
  });
  sessions.push(session);
  const router = createAppRouter(createMemoryHistory());
  installSessionNavigation(router, session);
  await router.push('/system/departments');
  expect(router.currentRoute.value.name).toBe('departments');
  await router.push('/system/users');
  expect(router.currentRoute.value.name).toBe('forbidden');
  await router.push('/system/roles');
  expect(router.currentRoute.value.name).toBe('forbidden');
});

test('background restore flipping mustChangePassword redirects open pages and preserves redirect on exit', async () => {
  const initial = {
    authContext: 'ctx-1',
    expiresAt: Date.now() + 60_000,
    mustChangePassword: false,
    user: {
      id: 'user-1',
      username: 'admin',
      displayName: '管理员',
      email: 'admin@example.com',
      roleId: 'role-admin',
      roleCode: 'super_admin',
      roleName: '超级管理员',
      isSuperAdmin: true,
      permissions: [],
    },
  };
  let currentSession: typeof initial | null = initial;
  const restore = vi.fn(async () => currentSession);
  const session = createSession({
    restore,
    login: async () => initial,
    logout: async () => undefined,
  });
  sessions.push(session);
  const router = createAppRouter(createMemoryHistory());
  installSessionNavigation(router, session);
  await router.push('/system/users');
  expect(router.currentRoute.value.name).toBe('users');
  currentSession = { ...initial, mustChangePassword: true };
  await session.restore(true);
  await vi.waitFor(() => {
    expect(router.currentRoute.value.name).toBe('change-password');
  });
  expect(router.currentRoute.value.query.redirect).toBe('/system/users');
  currentSession = null;
  await session.restore(true);
  await vi.waitFor(() => {
    expect(router.currentRoute.value.name).toBe('login');
  });
  expect(router.currentRoute.value.query.redirect).toBe('/system/users');
});
