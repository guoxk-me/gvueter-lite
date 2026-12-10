import {
  demoDirectoryUser,
  syncMockUserProfile,
  finishDemoPasswordChange,
} from '../identity/handlers';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw';
import { z } from 'zod';
import { createClientId } from '@/utils';
import { pickMockCopy, resolveRequestLocale } from '../locale';
import { prepareDemoPasswordCheck, createDemoPassword } from './demo-password';
import { accessSessionServer } from './mock-store';

const credentialsSchema = z.object({
  username: z.string(),
  password: z.string(),
  remember: z.boolean(),
});
const scenarioSchema = z.enum([
  'normal',
  'restore-failure',
  'login-failure',
  'logout-failure',
  'logout-unknown',
  'slow-restore',
]);
const fail = (status: number, code: string, message: string) =>
  HttpResponse.json({ code, message }, { status });

export const authHandlers = [
  http.get('/_mock/auth/session', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const snapshot = await accessSessionServer((state) => {
      if (state.session && state.session.expiresAt <= Date.now()) state.session = null;
      // AI modified: seed sessions keep their snapshot until a directory update has been persisted.
      if (state.session && state.directory && state.session.user.id !== 'other-user') {
        const directory = demoDirectoryUser(state.session.user.username, state.directory);
        if (!directory?.enabled || directory.id !== state.session.user.id) state.session = null;
        else Object.assign(state.session.user, directory);
      }
      return state;
    });
    await delay(snapshot.scenario === 'slow-restore' ? 1500 : 200);
    if (snapshot.scenario === 'restore-failure')
      return fail(
        503,
        'SESSION_UNAVAILABLE',
        pickMockCopy(
          lang,
          '会话服务暂时不可用，请重试。',
          'Session service is temporarily unavailable. Please try again.',
        ),
      );
    return snapshot.session
      ? HttpResponse.json({ data: snapshot.session })
      : fail(401, 'UNAUTHORIZED', pickMockCopy(lang, '请先登录。', 'Please sign in first.'));
  }),
  http.post('/_mock/auth/login', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const credentials = credentialsSchema.safeParse(await request.json());
    await delay(600);
    const scenario = await accessSessionServer((state) => state.scenario);
    if (scenario === 'login-failure')
      return fail(
        503,
        'LOGIN_UNAVAILABLE',
        pickMockCopy(
          lang,
          '登录服务暂时不可用，请重试。',
          'Sign-in service is temporarily unavailable. Please try again.',
        ),
      );
    // AI modified: use the requested simple preview login while retaining the identity-switch test account.
    const username = credentials.success ? credentials.data.username : '';
    const passwordMatches = credentials.success
      ? await prepareDemoPasswordCheck(username, credentials.data.password)
      : () => false;
    const remember = credentials.success && credentials.data.remember;
    const session = await accessSessionServer((state) => {
      const directory = demoDirectoryUser(username, state.directory);
      const matches = (directory?.enabled ?? username === 'other-user') && passwordMatches(state);
      if (!matches) return 'invalid' as const;
      const now = Date.now();
      // AI modified: use the original demo expiry defaults without loading a settings service.
      const expiresAt = now + (remember ? 7 * 24 : 8) * 60 * 60_000;
      state.session = {
        authContext: createClientId(),
        expiresAt: expiresAt,
        // AI modified: issued credentials enter the same first-login flow as the real API.
        mustChangePassword: !!state.passwords?.[username]?.expiresAt,
        user: directory ?? {
          id: username,
          username,
          displayName: '另一位用户',
          email: 'other@example.com',
          avatarUrl: null,
          departmentId: 'dept-product',
          departmentName: '产品设计部',
          roleId: 'role-member',
          roleCode: 'member',
          roleName: '普通成员',
          isSuperAdmin: false,
          permissions: [{ action: 'read', subject: 'Components' }],
        },
      };
      return state.session;
    });
    if (session === 'invalid')
      return fail(
        401,
        'INVALID_CREDENTIALS',
        pickMockCopy(
          lang,
          '用户名或密码不正确，请重试。',
          'Incorrect username or password. Please try again.',
        ),
      );
    return HttpResponse.json({ data: session });
  }),
  http.post('/_mock/auth/change-password', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const context = request.headers.get('X-Auth-Context');
    const body = (await request.json()) as { currentPassword?: string; newPassword?: string };
    await delay(200);
    const current = await accessSessionServer((state) => {
      if (state.session && state.session.expiresAt <= Date.now()) state.session = null;
      return state.session;
    });
    if (!current)
      return fail(401, 'UNAUTHORIZED', pickMockCopy(lang, '请先登录。', 'Please sign in first.'));
    if (current.authContext !== context)
      return fail(
        409,
        'AUTH_CONTEXT_MISMATCH',
        pickMockCopy(lang, '登录状态已变化。', 'Sign-in state has changed.'),
      );
    const invalidPassword = () =>
      fail(
        401,
        'INVALID_CREDENTIALS',
        pickMockCopy(lang, '密码不正确。', 'Current password is incorrect.'),
      );
    if (!body.currentPassword) return invalidPassword();
    const passwordMatches = await prepareDemoPasswordCheck(
      current.user.username,
      body.currentPassword,
    );
    if (!(await accessSessionServer(passwordMatches))) return invalidPassword();
    const minLength = 8;
    if (
      !body.newPassword ||
      body.newPassword.length < minLength ||
      body.newPassword.length > 64 ||
      !/[A-Za-z]/.test(body.newPassword) ||
      !/\d/.test(body.newPassword)
    )
      return fail(
        400,
        'INVALID_PASSWORD',
        pickMockCopy(
          lang,
          `密码长度须在 ${minLength} 至 64 位之间，且同时包含字母和数字。`,
          `Password must be ${minLength}–64 characters and include both letters and digits.`,
        ),
      );
    if (body.newPassword === body.currentPassword)
      return fail(
        400,
        'INVALID_PASSWORD',
        pickMockCopy(
          lang,
          '新密码不能与当前密码相同。',
          'New password must differ from current password.',
        ),
      );
    const replacement = await createDemoPassword(body.newPassword);
    const updated = await accessSessionServer((state) => {
      if (!state.session || state.session.expiresAt <= Date.now()) {
        state.session = null;
        return 'unauthorized' as const;
      }
      if (state.session.authContext !== context) return 'mismatch' as const;
      if (!passwordMatches(state)) return 'invalid' as const;
      state.passwords = { ...state.passwords, [state.session.user.username]: replacement };
      finishDemoPasswordChange(state, state.session.user.username);
      state.session = {
        ...state.session,
        authContext: createClientId(),
        mustChangePassword: false,
      };
      return state.session;
    });
    if (updated === 'invalid') return invalidPassword();
    if (updated === 'unauthorized')
      return fail(401, 'UNAUTHORIZED', pickMockCopy(lang, '请先登录。', 'Please sign in first.'));
    if (updated === 'mismatch')
      return fail(
        409,
        'AUTH_CONTEXT_MISMATCH',
        pickMockCopy(lang, '登录状态已变化。', 'Sign-in state has changed.'),
      );
    return HttpResponse.json({ data: updated });
  }),
  http.patch('/_mock/auth/profile', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const context = request.headers.get('X-Auth-Context');
    const body = (await request.json()) as {
      displayName?: string;
      email?: string | null;
      avatarUrl?: string | null;
    };
    await delay(150);
    const updated = await accessSessionServer((state) => {
      if (!state.session || state.session.expiresAt <= Date.now()) {
        state.session = null;
        return 'unauthorized' as const;
      }
      if (state.session.authContext !== context) return 'mismatch' as const;
      const displayName = body.displayName?.trim() || state.session.user.displayName;
      const email = body.email ?? null;
      state.session = {
        ...state.session,
        user: {
          ...state.session.user,
          displayName,
          email,
          avatarUrl: body.avatarUrl === undefined ? state.session.user.avatarUrl : body.avatarUrl,
        },
      };
      syncMockUserProfile(state, state.session.user.username, displayName, email);
      return state.session;
    });
    if (updated === 'unauthorized')
      return fail(401, 'UNAUTHORIZED', pickMockCopy(lang, '请先登录。', 'Please sign in first.'));
    if (updated === 'mismatch')
      return fail(
        409,
        'AUTH_CONTEXT_MISMATCH',
        pickMockCopy(lang, '登录状态已变化。', 'Sign-in state has changed.'),
      );
    return HttpResponse.json({ data: updated });
  }),
  http.post('/_mock/auth/logout', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const context = request.headers.get('X-Auth-Context');
    await delay(400);
    const outcome = await accessSessionServer((state) => {
      if (state.session && state.session.authContext !== context) return 'mismatch';
      if (state.scenario === 'logout-failure') return 'failure';
      state.session = null;
      return state.scenario === 'logout-unknown' ? 'unknown' : 'success';
    });
    if (outcome === 'mismatch')
      return fail(
        409,
        'AUTH_CONTEXT_CHANGED',
        pickMockCopy(lang, '登录状态已变化。', 'Sign-in state has changed.'),
      );
    if (outcome === 'failure')
      return fail(
        503,
        'LOGOUT_UNAVAILABLE',
        pickMockCopy(lang, '退出暂时不可用。', 'Sign-out is temporarily unavailable.'),
      );
    if (outcome === 'unknown') return HttpResponse.error();
    return HttpResponse.json({ data: { revoked: true } });
  }),
  // Scenario endpoints stay in the dev-only graph; tests exercise the real front-end request path.
  http.post('/_mock/auth/scenario', async ({ request }) => {
    const scenario = scenarioSchema.safeParse(await request.json());
    if (!scenario.success) return fail(400, 'INVALID_SCENARIO', '未知模拟场景');
    await accessSessionServer((state) => {
      state.scenario = scenario.data;
    });
    return HttpResponse.json({ data: { ok: true } });
  }),
  http.post('/_mock/auth/expire', async () => {
    await accessSessionServer((state) => {
      state.session = null;
    });
    return HttpResponse.json({ data: { ok: true } });
  }),
  http.all('/_mock/auth/*', () => fail(404, 'UNHANDLED_AUTH_MOCK', '未知模拟认证接口')),
];
