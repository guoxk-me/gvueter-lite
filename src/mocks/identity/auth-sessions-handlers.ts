import { accessSessionServer } from '../auth/mock-store';
import { prepareDemoPasswordCheck } from '../auth/demo-password';
import { z } from 'zod';
import { demoSecurityOverview, unlockDemoLogin, recordDemoPasswordAttempt } from './login-security';
import { mockAccess, readMockSettings, checkMockSession } from './settings';
import { http, HttpResponse } from 'msw/http';
import {
  writeReceipts,
  receiptKey,
  listDemoSessions,
  revokeDemoSessions,
  usersStore,
  fail,
  auditLogsStore,
  scopeForSession,
} from './state';

export const authSessionsHandlers = [
  http.post('/api/auth/verify-password', async ({ request }) => {
    const context = request.headers.get('X-Auth-Context');
    const session = await accessSessionServer((state) => state.session);
    if (!session || session.expiresAt <= Date.now()) return fail(401, 'UNAUTHORIZED', '请先登录。');
    if (session.authContext !== context)
      return fail(409, 'AUTH_CONTEXT_MISMATCH', '登录状态已变化。');
    const input = z.object({ password: z.string().min(1) }).safeParse(await request.json());
    if (!input.success) return fail(400, 'VALIDATION_FAILED', '请输入密码。');
    const passwordMatches = await prepareDemoPasswordCheck(
      session.user.username,
      input.data.password,
    );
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
        passwordMatches(state),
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
  http.get(
    '/api/security/login-overview',
    async ({ request }) =>
      (await mockAccess(request, 'AuditLog', 'read')) ??
      HttpResponse.json({ data: await demoSecurityOverview((await scopeForSession()).userIds) }),
  ),
  http.post('/api/security/login-locks/:id/unlock', async ({ request, params }) => {
    const denied = await mockAccess(request);
    if (denied) return denied;
    const { user } = await scopeForSession();
    if (!user?.isSuperAdmin) return fail(403, 'FORBIDDEN', '权限不足');
    if (!usersStore.some((u) => u.id === params.id) && params.id !== 'other-user')
      return fail(404, 'USER_NOT_FOUND', '账号不存在');
    await unlockDemoLogin(String(params.id), user.id);
    return HttpResponse.json({ data: { unlocked: true } });
  }),
  http.get('/api/auth/sessions', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const own = await accessSessionServer((state) =>
      listDemoSessions(state).filter((device) => device.userId === user.id),
    );
    return HttpResponse.json({ data: { records: own, total: own.length } });
  }),

  http.delete('/api/auth/sessions/others', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const revokedCount = await accessSessionServer((state) =>
      revokeDemoSessions(state, (device) => device.userId === user.id && !device.current),
    );
    return HttpResponse.json({ data: { revokedCount } });
  }),

  http.delete('/api/auth/sessions', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const revokedCount = await accessSessionServer((state) =>
      revokeDemoSessions(state, (device) => device.userId === user.id),
    );
    return HttpResponse.json({ data: { revokedCount } });
  }),

  http.delete('/api/auth/sessions/:id', async ({ params, request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const revoked = await accessSessionServer((state) =>
      revokeDemoSessions(state, (device) => device.id === params.id && device.userId === user.id),
    );
    if (!revoked) return fail(404, 'SESSION_NOT_FOUND', '会话不存在');
    return HttpResponse.json({ data: { revoked: true } });
  }),

  http.get('/api/sessions', async ({ request }) => {
    const caller = await checkMockSession(request);
    if (caller instanceof Response) return caller;
    if (!caller.isSuperAdmin) return fail(403, 'FORBIDDEN', '权限不足');
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    );
    const devices = await accessSessionServer(listDemoSessions);
    const filtered = keyword
      ? devices.filter((item) =>
          `${item.username} ${item.displayName} ${item.roleName} ${item.ipAddress} ${item.userAgent}`
            .toLowerCase()
            .includes(keyword),
        )
      : devices;
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.delete('/api/sessions/:id', async ({ params, request }) => {
    const caller = await checkMockSession(request);
    if (caller instanceof Response) return caller;
    if (!caller.isSuperAdmin) return fail(403, 'FORBIDDEN', '权限不足');
    const revoked = await accessSessionServer((state) =>
      revokeDemoSessions(state, (device) => device.id === params.id),
    );
    if (!revoked) return fail(404, 'SESSION_NOT_FOUND', '会话不存在或已失效');
    return HttpResponse.json({ data: { revoked: true } });
  }),

  http.get('/api/auth/write-receipts/:operation/:id', async ({ request, params }) => {
    const caller = await checkMockSession(request);
    if (caller instanceof Response) return caller;
    return HttpResponse.json({
      data: writeReceipts.has(receiptKey(request, String(params.operation), String(params.id))),
    });
  }),
  // --- Personal Activity ---

  http.get('/api/auth/activity', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 10) || 10),
    );
    const records = auditLogsStore.filter((item) => item.actorUserId === user.id);
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: records.slice(start, start + pageSize),
        total: records.length,
      },
    });
  }),
];
