import { apiClient } from '../auth';
import { auditLogListSchema, type AuditLogList, type AuditLogListQuery } from './contracts';

export * from './contracts';

export async function listAuditLogs(
  query: AuditLogListQuery = {},
  signal?: AbortSignal,
): Promise<AuditLogList> {
  return apiClient.get('/audit-logs', {
    schema: auditLogListSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      action: query.action?.trim() || undefined,
      status: query.status || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}
