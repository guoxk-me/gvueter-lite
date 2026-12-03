import { z } from 'zod';
export const jobCodes = [
  'cleanup_expired_sessions',
  'cleanup_completed_writes',
  'cleanup_old_audit_logs',
  'cleanup_job_runs',
] as const;
export const runStatuses = ['running', 'success', 'failure', 'skipped'] as const;
const payload = z.object({ retentionDays: z.number().int().min(1).max(365000) }).strict();
export const updateScheduledJobInputSchema = z
  .object({
    enabled: z.boolean(),
    cronExpression: z.string().min(1).max(100),
    description: z.string().max(500),
    payload,
    timeoutMs: z.number().int().min(1000).max(300000),
  })
  .partial()
  .strict()
  .refine((p) => Object.keys(p).length > 0);
export const scheduledJobSchema = z.object({
  id: z.string(),
  code: z.enum(jobCodes),
  name: z.string(),
  description: z.string(),
  cronExpression: z.string(),
  enabled: z.boolean(),
  payload,
  timeoutMs: z.number(),
  nextRunAt: z.string().nullable(),
  lastRunAt: z.string().nullable(),
  lastStatus: z.enum(runStatuses).nullable(),
  lastDurationMs: z.number().nullable(),
  lastSummary: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const scheduledJobRunSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  jobCode: z.enum(jobCodes),
  triggerType: z.enum(['manual', 'schedule']),
  triggeredByUserId: z.string().nullable(),
  triggeredByUsername: z.string().nullable(),
  status: z.enum(runStatuses),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  durationMs: z.number().nullable(),
  resultJson: z.object({ removed: z.number() }).nullable(),
  errorMessage: z.string().nullable(),
  createdAt: z.string(),
});
export const scheduledJobRunListSchema = z.object({
  records: z.array(scheduledJobRunSchema),
  total: z.number().int(),
});
export type ScheduledJob = z.infer<typeof scheduledJobSchema>;
export type JobPatch = z.infer<typeof updateScheduledJobInputSchema>;
export type JobRun = z.infer<typeof scheduledJobRunSchema>;
export type JobRunFilters = {
  page: number;
  pageSize: number;
  status?: JobRun['status'];
  triggerType?: JobRun['triggerType'];
};
