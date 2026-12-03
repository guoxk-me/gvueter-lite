import { http, HttpResponse } from 'msw/http';
import { getNextCronDate } from '@/utils/job-cron';
import {
  jobCodes,
  updateScheduledJobInputSchema,
  runStatuses,
  type ScheduledJob,
  type JobRun,
} from '@/api/jobs/contracts';
import type { AuditLogRecord } from '@/api/audit-logs/contracts';
import { accessSessionServer } from '../auth/mock-store';
import { mockAccess } from './settings';

export function mockJobHandlers(recordAudit: (entry: AuditLogRecord) => void) {
  const now = new Date().toISOString();
  const jobs: ScheduledJob[] = jobCodes.map((code, index) => {
    const enabled = index !== 2,
      cronExpression = index * 15 + ' 3 * * *';
    return {
      id: '00000000-0000-4000-8000-00000000000' + index,
      code,
      name: ['清理过期会话', '清理写入回执', '清理审计日志', '清理任务记录'][index]!,
      description: '',
      cronExpression,
      enabled,
      payload: { retentionDays: [7, 7, 90, 30][index]! },
      timeoutMs: 30000,
      nextRunAt: enabled ? getNextCronDate(cronExpression).toISOString() : null,
      lastRunAt: null,
      lastStatus: null,
      lastSummary: null,
      lastDurationMs: null,
      createdAt: now,
      updatedAt: now,
    };
  });
  const runs: JobRun[] = [];
  async function access(request: Request) {
    const denied = await mockAccess(request);
    if (denied) return denied;
    const user = await accessSessionServer((s) => s.session?.user);
    if (!user?.isSuperAdmin) return fail(403, 'FORBIDDEN');
    return user;
  }
  function fail(status: number, code: string) {
    return HttpResponse.json({ code, message: code }, { status });
  }
  return [
    http.get('/api/jobs', async ({ request }) => {
      const user = await access(request);
      return user instanceof Response ? user : HttpResponse.json({ data: jobs });
    }),
    http.patch('/api/jobs/:id', async ({ params, request }) => {
      const user = await access(request);
      if (user instanceof Response) return user;
      const job = jobs.find((j) => j.id === params.id);
      if (!job) return fail(404, 'JOB_NOT_FOUND');
      const parsed = updateScheduledJobInputSchema.safeParse(await request.json());
      if (!parsed.success) return fail(400, 'VALIDATION_FAILED');
      const patch = parsed.data,
        days = patch.payload?.retentionDays;
      if (
        days !== undefined &&
        (((job.code === 'cleanup_old_audit_logs' || job.code === 'cleanup_job_runs') && days < 7) ||
          (job.code === 'cleanup_job_runs' && days > 365))
      )
        return fail(400, 'VALIDATION_FAILED');
      if (patch.cronExpression !== undefined || patch.enabled !== undefined) {
        try {
          const next = getNextCronDate(patch.cronExpression ?? job.cronExpression);
          job.nextRunAt = (patch.enabled ?? job.enabled) ? next.toISOString() : null;
        } catch {
          return fail(400, 'INVALID_CRON_EXPRESSION');
        }
      }
      Object.assign(job, patch, { updatedAt: new Date().toISOString() });
      recordAudit({
        id: crypto.randomUUID(),
        action: 'admin.job_updated',
        createdAt: job.updatedAt,
        actorUserId: user.id,
        actorUsername: user.username,
        actorDisplayName: user.displayName,
        targetId: job.id,
        targetLabel: job.code,
        targetType: 'scheduled_job',
        detail: patch,
        status: 'success',
        ipAddress: '',
        userAgent: '',
      });
      return HttpResponse.json({ data: job });
    }),
    http.post('/api/jobs/:id/run', async ({ request, params }) => {
      const user = await access(request);
      if (user instanceof Response) return user;
      const job = jobs.find((j) => j.id === params.id);
      if (!job) return fail(404, 'JOB_NOT_FOUND');
      if (job.lastStatus === 'running') return fail(409, 'JOB_ALREADY_RUNNING');
      const startedAt = new Date().toISOString();
      job.lastStatus = 'running';
      job.lastRunAt = startedAt;
      const run: JobRun = {
        id: crypto.randomUUID(),
        jobId: job.id,
        jobCode: job.code,
        triggerType: 'manual',
        triggeredByUserId: user.id,
        triggeredByUsername: user.username,
        status: 'running',
        startedAt,
        finishedAt: null,
        durationMs: null,
        resultJson: null,
        errorMessage: null,
        createdAt: startedAt,
      };
      runs.unshift(run);
      recordAudit({
        id: crypto.randomUUID(),
        action: 'admin.job_triggered',
        createdAt: startedAt,
        actorUserId: user.id,
        actorUsername: user.username,
        actorDisplayName: user.displayName,
        targetId: job.id,
        targetLabel: job.code,
        targetType: 'scheduled_job',
        detail: { runId: run.id },
        status: 'success',
        ipAddress: '',
        userAgent: '',
      });
      await new Promise((resolve) => setTimeout(resolve, 350));
      run.finishedAt = new Date().toISOString();
      run.durationMs = Date.now() - Date.parse(startedAt);
      run.resultJson = { removed: 0 };
      run.status = 'success';
      job.lastStatus = 'success';
      job.lastDurationMs = run.durationMs;
      job.lastSummary = '0';
      return HttpResponse.json({ data: run }, { status: 201 });
    }),
    http.get('/api/jobs/:id/runs', async ({ request, params }) => {
      const user = await access(request);
      if (user instanceof Response) return user;
      if (!jobs.some((j) => j.id === params.id)) return fail(404, 'JOB_NOT_FOUND');
      const query = new URL(request.url).searchParams,
        status = query.get('status'),
        trigger = query.get('triggerType');
      if (
        (status && !runStatuses.some((s) => s === status)) ||
        (trigger && !['schedule', 'manual'].includes(trigger))
      )
        return fail(400, 'VALIDATION_FAILED');
      const records = runs.filter(
        (r) =>
          r.jobId === params.id &&
          (!status || r.status === status) &&
          (!trigger || r.triggerType === trigger),
      );
      const size = Math.min(100, Math.max(1, Number(query.get('pageSize') || 20))),
        start = (Math.max(1, Number(query.get('page') || 1)) - 1) * size;
      return HttpResponse.json({
        data: { total: records.length, records: records.slice(start, start + size) },
      });
    }),
  ];
}
