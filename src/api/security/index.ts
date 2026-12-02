import { z } from 'zod';
import { apiClient } from '../auth';
import { auditLogListSchema, type AuditLogListQuery } from '../audit-logs/contracts';
const account = z.object({
  userId: z.string(),
  username: z.string(),
  locked: z.boolean(),
  failedCount: z.number(),
  lastFailedAt: z.string(),
  lastIpAddress: z.string(),
  unlocksAt: z.string().nullable(),
});
const overview = z.object({
  accounts: z.array(account),
  threshold: z.number(),
  lockedAccounts: z.number(),
  sourceIps: z.number(),
  failedAttempts: z.number(),
});
export const getLoginSecurity = (signal?: AbortSignal) =>
  apiClient.get('/security/login-overview', { signal, schema: overview });
export const unlockLoginAccount = (id: string) =>
  apiClient.post(
    '/security/login-locks/' + encodeURIComponent(id) + '/unlock',
    {},
    { schema: z.object({ unlocked: z.boolean() }) },
  );
export const listFailedLogins = (query: AuditLogListQuery, signal?: AbortSignal) =>
  apiClient.get('/security/failed-logins', {
    params: { ...query },
    signal,
    schema: auditLogListSchema,
  });
