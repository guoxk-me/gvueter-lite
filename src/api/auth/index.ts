import { isAxiosError } from 'axios';
import { z } from 'zod';
import { ApiError, createHttpClient } from '../../http';
import { auditLogListSchema, type AuditLogList } from '../audit-logs/contracts';
import {
  authSessionListSchema,
  verifiedPasswordSchema,
  sessionSchema,
  type AuthSessionList,
  type ChangePasswordInput,
  type SessionGateway,
  type UpdateProfileInput,
} from './contracts';

const nullableSessionSchema = sessionSchema.nullable();
const logoutResponseSchema = z.object({ revoked: z.boolean() });

export const apiClient = createHttpClient({
  baseURL: '/api',
  withCredentials: true,
});

export interface ApiAuthBridge {
  getAuthContext: () => string | null;
  onAuthContextMismatch?: () => void;
  onUnauthorized?: () => void;
  onAccessDenied?: () => void;
}

let activeBridge: ApiAuthBridge | null = null;

apiClient.interceptors.request.use((config) => {
  const authContext = activeBridge?.getAuthContext();
  if (authContext && !config.headers.has('X-Auth-Context')) {
    config.headers.set('X-Auth-Context', authContext);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (!isAxiosError<{ code?: string }>(error)) return Promise.reject(error);
    const sentContext = error.config?.headers.get('X-Auth-Context');
    // AI modified: stale responses cannot invalidate a newer login or its permissions.
    if (!sentContext || sentContext !== activeBridge?.getAuthContext())
      return Promise.reject(error);
    const status = error.response?.status;
    const code = error.response?.data?.code;
    if (status === 409 && (code === 'AUTH_CONTEXT_MISMATCH' || code === 'AUTH_CONTEXT_CHANGED')) {
      activeBridge?.onAuthContextMismatch?.();
    } else if (status === 401 && code === 'UNAUTHORIZED') {
      (activeBridge?.onUnauthorized ?? activeBridge?.onAccessDenied)?.();
    } else if (status === 403 && code === 'FORBIDDEN') {
      activeBridge?.onAccessDenied?.();
    }
    return Promise.reject(error);
  },
);

export function configureApiAuthBridge(bridge: ApiAuthBridge | null): void {
  activeBridge = bridge;
}

const revokeSessionResultSchema = z.object({ revoked: z.boolean() });
const revokeOthersResultSchema = z.object({ revokedCount: z.number().int().nonnegative() });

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
    schema: revokeSessionResultSchema,
  });
}

export async function revokeOtherAuthSessions(): Promise<{ revokedCount: number }> {
  return apiClient.delete('/auth/sessions/others', {
    schema: revokeOthersResultSchema,
  });
}

export async function revokeAllAuthSessions(): Promise<{ revokedCount: number }> {
  return apiClient.delete('/auth/sessions', {
    schema: revokeOthersResultSchema,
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
          schema: logoutResponseSchema,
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
  sessions: (context: string | undefined) => [context ?? '', 'dashboard-sessions'] as const,
  activity: (context: string | undefined) => [context ?? '', 'profile-own-activity'] as const,
};
