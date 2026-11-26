import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw';
import { z } from 'zod';
import { pickMockCopy, resolveRequestLocale } from '../locale';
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
    if (
      !credentials.success ||
      !(
        (credentials.data.username === 'admin' && credentials.data.password === '123456') ||
        (credentials.data.username === 'other-user' && credentials.data.password === 'demo-only')
      )
    )
      return fail(
        401,
        'INVALID_CREDENTIALS',
        pickMockCopy(
          lang,
          '用户名或密码不正确，请重试。',
          'Incorrect username or password. Please try again.',
        ),
      );
    const { username, remember } = credentials.data;
    const session = await accessSessionServer((state) => {
      state.session = {
        authContext: crypto.randomUUID(),
        expiresAt: Date.now() + (remember ? 7 * 24 : 8) * 60 * 60 * 1000,
        user: {
          id: username,
          username,
          displayName: username === 'admin' ? '示例用户' : '另一位用户',
          roleName: '预览账号',
        },
      };
      return state.session;
    });
    return HttpResponse.json({ data: session });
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
