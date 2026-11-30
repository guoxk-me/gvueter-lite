import { z } from 'zod';
import { ApiError, createHttpClient } from '../../http';
import { auditLogListSchema, type AuditLogList } from '../audit-logs/contracts';
import {
  authSessionListSchema,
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
    const status =
      typeof error === 'object' &&
      error !== null &&
      'response' in error &&
      typeof (error as { response?: { status?: unknown } }).response?.status === 'number'
        ? (error as { response: { status: number } }).response.status
        : undefined;
    const code =
      typeof error === 'object' &&
      error !== null &&
      'response' in error &&
      typeof (error as { response?: { data?: { code?: unknown } } }).response?.data?.code ===
        'string'
        ? (error as { response: { data: { code: string } } }).response.data.code
        : undefined;
    if (status === 409 && (code === 'AUTH_CONTEXT_MISMATCH' || code === 'AUTH_CONTEXT_CHANGED')) {
      activeBridge?.onAuthContextMismatch?.();
    } else if (status === 401 && code === 'UNAUTHORIZED') {
      activeBridge?.onUnauthorized?.();
    }
    return Promise.reject(error);
  },
);

export function configureApiAuthBridge(bridge: ApiAuthBridge | null): void {
  activeBridge = bridge;
}

const revokeSessionResultSchema = z.object({ revoked: z.boolean() });
const revokeOthersResultSchema = z.object({ revokedCount: z.number().int().nonnegative() });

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
