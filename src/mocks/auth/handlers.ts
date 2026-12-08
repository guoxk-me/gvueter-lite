import { accountSecurityHandlers, demoAuthenticatorStep } from './account-security';
import {
  demoDirectoryUser,
  syncMockUserProfile,
  finishDemoPasswordChange,
} from '../identity/handlers';
import { readMockSettings } from '../identity/settings';
import { isDemoLoginLocked, recordDemoPasswordAttempt } from '../identity/login-security';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw';
import { z } from 'zod';
import { pickMockCopy, resolveRequestLocale } from '../locale';
import { prepareDemoPasswordCheck, createDemoPassword } from './demo-password';
import { accessSessionServer } from './mock-store';

const credentialsSchema = z.object({
  username: z.string(),
  password: z.string(),
  remember: z.boolean(),
  otpCode: z.string().optional(),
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
  ...accountSecurityHandlers,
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
      : fail(401, 'UNAUTHENTICATED', pickMockCopy(lang, '请先登录。', 'Please sign in first.'));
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
    const otpCode = credentials.success ? credentials.data.otpCode : undefined;
    const secret = await accessSessionServer((state) => {
      const account = demoDirectoryUser(username, state.directory);
      return state.factors?.[account?.id ?? username]?.secret;
    });
    const step = await demoAuthenticatorStep(secret, otpCode);
    const { security } = readMockSettings();
    const session = await accessSessionServer((state) => {
      const directory = demoDirectoryUser(username, state.directory);
      const accountId = directory?.id ?? (username === 'other-user' ? 'other-user' : null);
      const matches = (directory?.enabled ?? username === 'other-user') && passwordMatches(state);
      const factor = accountId ? state.factors?.[accountId] : undefined;
      if (matches && accountId && factor?.secret && !otpCode)
        return isDemoLoginLocked(state, accountId, security.maxLoginFailures)
          ? 'locked'
          : 'otp-required';
      const otpMatches = !factor?.secret || (factor.secret === secret && step > factor.lastStep);
      const decision = recordDemoPasswordAttempt(
        state,
        accountId,
        username,
        'auth.login',
        matches && otpMatches,
        security.maxLoginFailures,
      );
      if (decision === 'invalid' && matches && !otpMatches) return 'otp-invalid';
      if (decision !== 'accepted') return decision;
      if (factor?.secret) factor.lastStep = step;
      const now = Date.now();
      const idleMs = remember ? 7 * 86_400_000 : security.sessionIdleTimeoutMinutes * 60_000;
      const absoluteExpiresAt = now + (remember ? security.rememberMeDays : 1) * 86_400_000;
      state.sessionPolicy = {
        idleMs,
        absoluteExpiresAt,
        id: crypto.randomUUID(),
        startedAt: now,
        remember,
      };
      state.session = {
        authContext: crypto.randomUUID(),
        expiresAt: Math.min(now + idleMs, absoluteExpiresAt),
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
    if (session === 'otp-required') return fail(401, 'TOTP_REQUIRED', '请输入认证器验证码');
    if (session === 'otp-invalid') return fail(400, 'INVALID_TOTP', '请输入新的验证码');
    if (session === 'locked') return fail(429, 'LOGIN_RETRY_LATER', '请稍后重试');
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
    const minLength = readMockSettings().security.passwordMinLength;
    if (!body.newPassword || body.newPassword.length < minLength || body.newPassword.length > 64)
      return fail(
        400,
        'INVALID_PASSWORD',
        pickMockCopy(
          lang,
          `密码长度须在 ${minLength} 至 64 位之间。`,
          `Password must be between ${minLength} and 64 characters.`,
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
      state.session = { ...state.session, mustChangePassword: false };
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
    return new HttpResponse(null, { status: 204 });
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
