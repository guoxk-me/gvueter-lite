import { demoDirectoryUser } from '../identity/handlers';
import { readMockSettings } from '../identity/settings';
import { recordDemoPasswordAttempt } from '../identity/login-security';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw';
import { z } from 'zod';
import { pickMockCopy, resolveRequestLocale } from '../locale';
import { checkDemoPassword, createDemoPassword } from './demo-password';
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
      if (state.session?.user.username === 'lin.wei') {
        const directory = demoDirectoryUser('lin.wei');
        if (!directory?.enabled) state.session = null;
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
    const requested = credentials.success ? credentials.data.username : '';
    const directory = demoDirectoryUser(requested);
    const accountId = directory?.id ?? (requested === 'other-user' ? 'other-user' : null);
    const matches =
      credentials.success &&
      (requested !== 'lin.wei' || !!directory?.enabled) &&
      (await checkDemoPassword(requested, credentials.data.password));
    const username = requested;
    const remember = credentials.success && credentials.data.remember;
    const isSuperAdmin = username === 'admin';
    const { security } = readMockSettings();
    const session = await accessSessionServer((state) => {
      const decision = recordDemoPasswordAttempt(
        state,
        accountId,
        requested,
        'auth.login',
        matches,
        security.maxLoginFailures,
      );
      if (decision !== 'accepted') return decision;
      const now = Date.now();
      const idleMs = remember ? 7 * 86_400_000 : security.sessionIdleTimeoutMinutes * 60_000;
      const absoluteExpiresAt = now + (remember ? security.rememberMeDays : 1) * 86_400_000;
      state.sessionPolicy = { idleMs, absoluteExpiresAt };
      state.session = {
        authContext: crypto.randomUUID(),
        expiresAt: Math.min(now + idleMs, absoluteExpiresAt),
        mustChangePassword: false,
        user: {
          id: username,
          username,
          displayName: isSuperAdmin ? '示例用户' : '另一位用户',
          email: isSuperAdmin ? 'admin@example.com' : 'other@example.com',
          avatarUrl: null,
          departmentId: isSuperAdmin ? 'dept-hq' : 'dept-product',
          departmentName: isSuperAdmin ? '总部' : '产品设计部',
          roleId: isSuperAdmin ? 'role-super-admin' : 'role-member',
          roleCode: isSuperAdmin ? 'super_admin' : 'member',
          roleName: isSuperAdmin ? '预览账号' : '普通成员',
          isSuperAdmin,
          permissions: isSuperAdmin ? [] : [{ action: 'read', subject: 'Components' }],
          ...(requested === 'lin.wei' ? directory : {}),
        },
      };
      return state.session;
    });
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
  http.post('/api/auth/verify-password', async ({ request }) => {
    const context = request.headers.get('X-Auth-Context');
    const session = await accessSessionServer((state) => state.session);
    if (!session || session.expiresAt <= Date.now()) return fail(401, 'UNAUTHORIZED', '请先登录。');
    if (session.authContext !== context)
      return fail(409, 'AUTH_CONTEXT_MISMATCH', '登录状态已变化。');
    const input = z.object({ password: z.string().min(1) }).safeParse(await request.json());
    if (!input.success) return fail(400, 'VALIDATION_FAILED', '请输入密码。');
    const matches = await checkDemoPassword(session.user.username, input.data.password);
    const threshold = readMockSettings().security.maxLoginFailures;
    // AI modified: audit, revoke or renew only the still-current session in one storage transaction.
    const outcome = await accessSessionServer((state) => {
      const { session: current, sessionPolicy } = state;
      const now = Date.now();
      if (!current || current.expiresAt <= now) return 'expired';
      if (context !== current.authContext) return 'changed';
      const decision = recordDemoPasswordAttempt(
        state,
        current.user.id,
        current.user.username,
        'auth.unlock_screen',
        matches,
        threshold,
      );
      if (decision !== 'accepted') return decision;
      if (sessionPolicy)
        current.expiresAt = Math.min(now + sessionPolicy.idleMs, sessionPolicy.absoluteExpiresAt);
      return 'verified';
    });
    if (outcome === 'locked') return fail(429, 'LOGIN_RETRY_LATER', '请稍后重试');
    if (outcome === 'invalid') return fail(401, 'INVALID_CREDENTIALS', '密码不正确。');
    if (outcome === 'expired') return fail(401, 'UNAUTHORIZED', '请先登录。');
    if (outcome === 'changed') return fail(409, 'AUTH_CONTEXT_MISMATCH', '登录状态已变化。');
    return HttpResponse.json({ data: { verified: true } });
  }),
  http.post('/_mock/auth/change-password', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const context = request.headers.get('X-Auth-Context');
    const body = (await request.json()) as { currentPassword?: string; newPassword?: string };
    await delay(200);
    const current = await accessSessionServer((state) => state.session);
    if (!current) return fail(401, 'UNAUTHORIZED', '请先登录。');
    if (current.authContext !== context)
      return fail(409, 'AUTH_CONTEXT_MISMATCH', '登录状态已变化。');
    if (
      !body.currentPassword ||
      !(await checkDemoPassword(current.user.username, body.currentPassword))
    )
      return fail(401, 'INVALID_CREDENTIALS', '密码不正确。');
    if (!body.newPassword || body.newPassword.length < 8 || body.newPassword.length > 64)
      return fail(400, 'INVALID_PASSWORD', '密码长度须在 8 至 64 位之间。');
    const replacement = await createDemoPassword(body.newPassword);
    const updated = await accessSessionServer((state) => {
      if (!state.session) return 'unauthorized' as const;
      if (state.session.authContext !== context) return 'mismatch' as const;
      (state.passwords ??= {})[state.session.user.username] = replacement;
      state.session = { ...state.session, mustChangePassword: false };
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
      if (!state.session) return 'unauthorized' as const;
      if (state.session.authContext !== context) return 'mismatch' as const;
      state.session = {
        ...state.session,
        user: {
          ...state.session.user,
          displayName: body.displayName?.trim() || state.session.user.displayName,
          email: body.email ?? null,
          avatarUrl: body.avatarUrl === undefined ? state.session.user.avatarUrl : body.avatarUrl,
        },
      };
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
