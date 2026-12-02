import type { AuditLogRecord } from '../../api/audit-logs/contracts';
import { readMockSettings } from './settings';
import { accessSessionServer, type MockSessionState } from '../auth/mock-store';
// AI modified: keep login events in the simulated server, with atomic updates across tabs.
function history(state: MockSessionState) {
  return (state.loginEvents ??= Array.from({ length: 5 }, (_, i) =>
    event('demo-viewer', 'chen.mo', 'failure', Date.now() - 60000 * (i + 1)),
  ));
}
export function loginEvents() {
  return accessSessionServer(history);
}
function event(
  id: string | null,
  username: string,
  status: 'success' | 'failure',
  time = Date.now(),
): AuditLogRecord {
  return {
    id: crypto.randomUUID(),
    actorUserId: id,
    actorUsername: username,
    actorDisplayName: username,
    action: 'auth.login',
    targetType: 'user',
    targetId: id,
    targetLabel: username,
    status,
    ipAddress: '127.0.0.1',
    userAgent: 'Mock browser',
    createdAt: new Date(time).toISOString(),
    detail: status === 'failure' ? { reason: 'INVALID_CREDENTIALS' } : {},
  };
}
export function recordDemoLogin(id: string | null, name: string, status: 'success' | 'failure') {
  return accessSessionServer((state) => {
    const events = history(state);
    events.unshift(event(id, name, status));
    events.splice(2000);
  });
}
export function unlockDemoLogin(id: string, actor: string) {
  return accessSessionServer((state) => {
    history(state).unshift({
      ...event(actor, actor, 'success'),
      targetId: id,
      action: 'admin.login_unlocked',
    });
  });
}
export async function demoSecurityOverview(ids?: Set<string>) {
  const events = await loginEvents(),
    threshold = readMockSettings().security.maxLoginFailures;
  const recent = events.filter(
    (e) =>
      e.status === 'failure' &&
      Date.parse(e.createdAt) > Date.now() - 86400000 &&
      (!ids || ids.has(e.actorUserId ?? '')),
  );
  const accounts = [
    ...new Set(recent.flatMap((e) => (e.actorUserId ? [e.actorUserId] : []))),
  ].flatMap((userId) => {
    const reset = events.find(
      (e) =>
        e.status === 'success' &&
        ((e.action === 'auth.login' && e.actorUserId === userId) ||
          (e.action === 'admin.login_unlocked' && e.targetId === userId)),
    );
    const after = Math.max(Date.now() - 900000, reset ? Date.parse(reset.createdAt) : 0);
    const attempts = recent.filter(
        (e) => e.actorUserId === userId && Date.parse(e.createdAt) > after,
      ),
      latest = attempts[0];
    if (!latest) return [];
    const locking = attempts[threshold - 1];
    return [
      {
        userId,
        username: latest.actorUsername,
        locked: !!locking,
        failedCount: attempts.length,
        unlocksAt: locking ? new Date(Date.parse(locking.createdAt) + 900000).toISOString() : null,
        lastFailedAt: latest.createdAt,
        lastIpAddress: latest.ipAddress,
      },
    ];
  });
  return {
    accounts,
    threshold,
    lockedAccounts: accounts.filter((a) => a.locked).length,
    failedAttempts: recent.length,
    sourceIps: new Set(recent.map((e) => e.ipAddress)).size,
  };
}
