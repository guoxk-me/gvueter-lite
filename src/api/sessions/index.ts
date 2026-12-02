import { z } from 'zod';
import { apiClient } from '../auth';
import {
  adminSessionListSchema,
  type AdminSessionList,
  type AdminSessionListQuery,
} from './contracts';

export * from './contracts';

const revokeAdminSessionResultSchema = z.object({ revoked: z.boolean() });

export async function listAdminSessions(
  query: AdminSessionListQuery = {},
  signal?: AbortSignal,
): Promise<AdminSessionList> {
  return apiClient.get('/sessions', {
    schema: adminSessionListSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

export async function revokeAdminSession(id: string): Promise<{ revoked: boolean }> {
  return apiClient.delete(`/sessions/${encodeURIComponent(id)}`, {
    schema: revokeAdminSessionResultSchema,
  });
}

export const sessionsQueryKeys = {
  list: (context: string | undefined) => [context ?? '', 'system-sessions'] as const,
};
