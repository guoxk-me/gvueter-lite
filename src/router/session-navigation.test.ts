import { createMemoryHistory } from 'vue-router';
import { afterEach, expect, test } from 'vite-plus/test';
import { createAppRouter } from './index';
import { installSessionNavigation, safeReturnPath } from './session-navigation';
import { createSession, type Session } from '../auth/session';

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
  expect(safeReturnPath(target)).toBe('/');
});
test('safe return targets keep query and fragment', () => {
  expect(safeReturnPath('/components/forms?mode=first#details')).toBe(
    '/components/forms?mode=first#details',
  );
});
test('anonymous deep links keep their destination and authenticated login visits return there', async () => {
  const account = {
    authContext: 'test',
    expiresAt: Date.now() + 60_000,
    user: { id: 'test', username: 'test', displayName: '测试用户', roleName: '预览账号' },
  };
  let isLoggedIn = false;
  const session = createSession({
    restore: async () => (isLoggedIn ? account : null),
    login: async () => {
      isLoggedIn = true;
      return account;
    },
    logout: async () => undefined,
  });
  sessions.push(session);
  const router = createAppRouter(createMemoryHistory());
  installSessionNavigation(router, session);
  await router.push('/components/forms?mode=first#details');
  expect(router.currentRoute.value.name).toBe('login');
  expect(router.currentRoute.value.query.redirect).toBe('/components/forms?mode=first#details');
  await session.login({ username: 'test', password: 'test', remember: false });
  await router.replace('/');
  await router.push('/login?redirect=%2Fcomponents%2Fforms%3Fmode%3Dfirst%23details');
  expect(router.currentRoute.value.fullPath).toBe('/components/forms?mode=first#details');
});
