import { accessSessionServer } from '../auth/mock-store';
import { checkDemoPassword } from '../auth/demo-password';
import { z } from 'zod';
import { demoSecurityOverview, unlockDemoLogin, recordDemoPasswordAttempt } from './login-security';
import { mockAccess, readMockSettings, checkMockSession } from './settings';
import { http, HttpResponse } from 'msw/http';
import {
  writeReceipts,
  receiptKey,
  sessionsStore,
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
    const own = sessionsStore.filter((item) => item.userId === user.id);
    return HttpResponse.json({ data: { records: own, total: own.length } });
  }),

  http.delete('/api/auth/sessions/others', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    let revokedCount = 0;
    for (let i = sessionsStore.length - 1; i >= 0; i--) {
      if (sessionsStore[i]!.userId === user.id && !sessionsStore[i]!.current) {
        sessionsStore.splice(i, 1);
        revokedCount++;
      }
    }
    return HttpResponse.json({ data: { revokedCount } });
  }),

  http.delete('/api/auth/sessions', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    let revokedCount = 0;
    for (let i = sessionsStore.length - 1; i >= 0; i--) {
      if (sessionsStore[i]!.userId === user.id) {
        sessionsStore.splice(i, 1);
        revokedCount++;
      }
    }
    await accessSessionServer((state) => {
      if (state.session?.user.id === user.id) state.session = null;
    });
    return HttpResponse.json({ data: { revokedCount } });
  }),

  http.delete('/api/auth/sessions/:id', async ({ params, request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const index = sessionsStore.findIndex(
      (item) => item.id === params.id && item.userId === user.id,
    );
    if (index === -1) return fail(404, 'SESSION_NOT_FOUND', '会话不存在');
    const [removed] = sessionsStore.splice(index, 1);
    if (removed?.current) {
      await accessSessionServer((state) => {
        if (state.session?.user.id === user.id) state.session = null;
      });
    }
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
    const filtered = keyword
      ? sessionsStore.filter((item) =>
          `${item.username} ${item.displayName} ${item.roleName} ${item.ipAddress} ${item.userAgent}`
            .toLowerCase()
            .includes(keyword),
        )
      : sessionsStore;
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
    const index = sessionsStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'SESSION_NOT_FOUND', '会话不存在或已失效');
    const [removed] = sessionsStore.splice(index, 1);
    if (removed?.current && removed.userId === caller.id) {
      await accessSessionServer((state) => {
        if (state.session?.user.id === caller.id) state.session = null;
      });
    }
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
