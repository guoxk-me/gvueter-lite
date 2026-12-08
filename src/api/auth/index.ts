import { revokeCountResultSchema, revokeResultSchema } from '../shared/results';
import { apiClient } from '../client';
import { z } from 'zod';
import { ApiError } from '../../http';
import { auditLogListSchema, type AuditLogList } from '../audit-logs/contracts';
import {
  authSessionListSchema,
  accountFactorsSchema,
  factorChangeSchema,
  recoveredAccountSchema,
  type AuthenticatorChange,
  verifiedPasswordSchema,
  sessionSchema,
  type AuthSessionList,
  type ChangePasswordInput,
  type SessionGateway,
  type UpdateProfileInput,
} from './contracts';

export * from './contracts';

const nullableSessionSchema = sessionSchema.nullable();

// AI modified: this read only confirms a write already committed for the verified account.
export function hasWriteReceipt(
  operation: 'publish-announcement' | 'upload-file',
  operationId: string,
  context: string,
) {
  return apiClient.get(`/auth/write-receipts/${operation}/${operationId}`, {
    schema: z.boolean(),
    headers: { 'X-Auth-Context': context },
  });
}

export async function listAuthSessions(signal?: AbortSignal): Promise<AuthSessionList> {
  return apiClient.get('/auth/sessions', {
    schema: authSessionListSchema,
    signal,
  });
}

export async function revokeAuthSession(id: string): Promise<{ revoked: boolean }> {
  return apiClient.delete(`/auth/sessions/${encodeURIComponent(id)}`, {
    schema: revokeResultSchema,
  });
}

export async function revokeOtherAuthSessions(): Promise<{ revokedCount: number }> {
  return apiClient.delete('/auth/sessions/others', {
    schema: revokeCountResultSchema,
  });
}

export async function revokeAllAuthSessions(): Promise<{ revokedCount: number }> {
  return apiClient.delete('/auth/sessions', {
    schema: revokeCountResultSchema,
  });
}

export async function listOwnActivity(
  query: { page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<AuditLogList> {
  return apiClient.get('/auth/activity', {
    schema: auditLogListSchema,
    params: {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 10,
    },
    signal,
  });
}

export function createRealSessionGateway(): SessionGateway {
  return {
    async restore(signal) {
      try {
        return await apiClient.get('/auth/session', {
          schema: nullableSessionSchema,
          signal,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    login: (credentials, signal) =>
      apiClient.post('/auth/login', credentials, { schema: sessionSchema, signal }),
    async logout(authContext, signal) {
      await apiClient.post(
        '/auth/logout',
        {},
        {
          schema: revokeResultSchema,
          headers: { 'X-Auth-Context': authContext },
          signal,
        },
      );
    },
    changePassword: (authContext: string, input: ChangePasswordInput, signal?: AbortSignal) =>
      apiClient.post('/auth/change-password', input, {
        schema: sessionSchema,
        headers: { 'X-Auth-Context': authContext },
        signal,
      }),
    updateProfile: (authContext: string, input: UpdateProfileInput, signal?: AbortSignal) =>
      apiClient.patch('/auth/profile', input, {
        schema: sessionSchema,
        headers: { 'X-Auth-Context': authContext },
        signal,
      }),
  };
}

export function verifyOwnPassword(password: string, context: string, signal: AbortSignal) {
  return apiClient.post(
    '/auth/verify-password',
    { password },
    {
      headers: { 'X-Auth-Context': context },
      signal,
      schema: verifiedPasswordSchema,
    },
  );
}

export const authQueryKeys = {
  factors: (context: string) => [context, 'account-factors'] as const,
  sessions: (context: string | undefined) => [context ?? '', 'dashboard-sessions'] as const,
  activity: (context: string | undefined) => [context ?? '', 'profile-own-activity'] as const,
};

// AI modified: bind each credential change to the account displaying the security form.
export function getAccountFactors(context: string, signal?: AbortSignal) {
  return apiClient.get('/auth/factors', {
    schema: accountFactorsSchema,
    headers: { 'X-Auth-Context': context },
    signal,
  });
}
export function changeAuthenticator(
  context: string,
  password: string,
  otpCode: string,
  change: AuthenticatorChange,
) {
  return apiClient.post(
    '/auth/authenticator',
    { ...change, password, otpCode },
    { schema: factorChangeSchema, headers: { 'X-Auth-Context': context } },
  );
}
export function issueRecoveryCode(context: string, password: string, otpCode?: string) {
  return apiClient.post(
    '/auth/recovery-code',
    { password, otpCode },
    { schema: factorChangeSchema, headers: { 'X-Auth-Context': context } },
  );
}
export function recoverAccount(username: string, recoveryCode: string, newPassword: string) {
  return apiClient.post(
    '/auth/recover',
    { username, recoveryCode, newPassword },
    { schema: recoveredAccountSchema },
  );
}
