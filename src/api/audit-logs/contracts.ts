import { z } from 'zod';

export const AUDIT_ACTIONS = [
  'admin.job_updated',
  'admin.job_triggered',
  'auth.login',
  'auth.unlock_screen',
  'auth.security_verification',
  'auth.password_recovered',
  'auth.factors_updated',
  'audit.exported',
  'admin.login_unlocked',
  'settings.update',
  'users.batch_import',
  'dicts.batch_import',
  'auth.logout',
  'auth.password_changed',
  'auth.profile_updated',
  'admin.user_created',
  'admin.user_updated',
  'admin.user_deleted',
  'admin.password_reset',
  'admin.role_created',
  'admin.role_updated',
  'admin.role_deleted',
  'admin.session_revoked',
  'admin.dict_type_created',
  'admin.dict_type_updated',
  'admin.dict_type_deleted',
  'admin.dict_item_created',
  'admin.dict_item_updated',
  'admin.dict_item_deleted',
  'admin.announcement_published',
  'admin.announcement_deleted',
  'admin.file_deleted',
  'admin.department_created',
  'admin.department_updated',
  'admin.department_deleted',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type AuditStatus = 'success' | 'failure';

export const auditLogRecordSchema = z.object({
  id: z.string().min(1),
  actorUserId: z.string().nullable(),
  actorUsername: z.string(),
  actorDisplayName: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  targetLabel: z.string(),
  status: z.enum(['success', 'failure']),
  ipAddress: z.string(),
  userAgent: z.string(),
  detail: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

export type AuditLogRecord = z.infer<typeof auditLogRecordSchema>;

export const auditLogListSchema = z.object({
  records: z.array(auditLogRecordSchema),
  total: z.number().int().nonnegative(),
});

export type AuditLogList = z.infer<typeof auditLogListSchema>;

export interface AuditLogListQuery {
  keyword?: string;
  action?: string;
  status?: AuditStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}
