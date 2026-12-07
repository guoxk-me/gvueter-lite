import { loginSecuritySchema, unlockResultSchema } from './contracts';
export * from './contracts';
import { apiClient } from '../client';
import { auditLogListSchema, type AuditLogListQuery } from '../audit-logs/contracts';
export const getLoginSecurity = (signal?: AbortSignal) =>
  apiClient.get('/security/login-overview', { signal, schema: loginSecuritySchema });
export const unlockLoginAccount = (id: string) =>
  apiClient.post(
    '/security/login-locks/' + encodeURIComponent(id) + '/unlock',
    {},
    { schema: unlockResultSchema },
  );
export const listFailedLogins = (query: AuditLogListQuery, signal?: AbortSignal) =>
  apiClient.get('/security/failed-logins', {
    params: { ...query },
    signal,
    schema: auditLogListSchema,
  });

export const securityQueryKeys = {
  overview: (context: string | undefined) => [context ?? '', 'login-security'] as const,
  failures: (context: string | undefined) => [context ?? '', 'login-failures'] as const,
};
