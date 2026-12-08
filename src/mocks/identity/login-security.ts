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
// AI modified: use the same ordered events for lockout enforcement and the security overview.
function failedPasswordAttempts(events: AuditLogRecord[], userId: string) {
  const attempts: AuditLogRecord[] = [];
  const windowStart = Date.now() - 15 * 60_000;
  for (const entry of events) {
    if (Date.parse(entry.createdAt) <= windowStart) break;
    if (
      (entry.action === 'admin.login_unlocked' || entry.action === 'auth.password_recovered') &&
      entry.status === 'success' &&
      entry.targetId === userId
    )
      break;
    if (
      entry.actorUserId !== userId ||
      !['auth.login', 'auth.unlock_screen', 'auth.security_verification'].includes(entry.action)
    )
      continue;
    if (entry.status === 'success') break;
    if (entry.detail.reason === 'INVALID_CREDENTIALS') attempts.push(entry);
  }
  return attempts;
}

export function isDemoLoginLocked(state: MockSessionState, id: string, threshold: number) {
  return failedPasswordAttempts(history(state), id).length >= threshold;
}
export function recordDemoPasswordAttempt(
  state: MockSessionState,
  id: string | null,
  username: string,
  action: 'auth.login' | 'auth.unlock_screen' | 'auth.security_verification',
  matches: boolean,
  threshold: number,
) {
  const events = history(state);
  const failures = id ? failedPasswordAttempts(events, id).length : 0;
  const locked = failures >= threshold;
  if (locked && action === 'auth.login') return 'locked';
  const attempt = event(id, username, matches && !locked ? 'success' : 'failure');
  events.unshift({
    ...attempt,
    action,
    detail: locked ? { reason: 'LOGIN_RETRY_LATER' } : attempt.detail,
  });
  events.splice(2000);
  if (locked) return 'locked';
  if (matches) return 'accepted';
  if (action === 'auth.unlock_screen' && failures + 1 >= threshold) {
    state.session = null;
    return 'locked';
  }
  return 'invalid';
}
export function recordDemoRecovery(state: MockSessionState, userId: string, username: string) {
  history(state).unshift({
    ...event(userId, username, 'success'),
    action: 'auth.password_recovered',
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
      ['auth.login', 'auth.unlock_screen', 'auth.security_verification'].includes(e.action) &&
      e.status === 'failure' &&
      Date.parse(e.createdAt) > Date.now() - 86400000 &&
      (!ids || ids.has(e.actorUserId ?? '')),
  );
  const accounts = [
    ...new Set(recent.flatMap((e) => (e.actorUserId ? [e.actorUserId] : []))),
  ].flatMap((userId) => {
    const attempts = failedPasswordAttempts(events, userId);
    const latest = attempts[0];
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
