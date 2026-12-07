import { apiClient } from '../client';
import {
  scheduledJobSchema,
  scheduledJobRunSchema,
  scheduledJobRunListSchema,
  type JobPatch,
  type JobRunFilters,
} from './contracts';
export * from './contracts';
export const listScheduledJobs = (signal?: AbortSignal) =>
  apiClient.get('/jobs', { schema: scheduledJobSchema.array(), signal });
export const updateScheduledJob = (id: string, patch: JobPatch) =>
  apiClient.patch(`/jobs/${encodeURIComponent(id)}`, patch, { schema: scheduledJobSchema });
export const runScheduledJob = (id: string) =>
  apiClient.post(`/jobs/${encodeURIComponent(id)}/run`, undefined, {
    schema: scheduledJobRunSchema,
    timeout: 310000,
  });
export const listScheduledJobRuns = (id: string, filters: JobRunFilters, signal?: AbortSignal) =>
  apiClient.get(`/jobs/${encodeURIComponent(id)}/runs`, {
    schema: scheduledJobRunListSchema,
    params: filters,
    signal,
  });
export const jobsQueryKeys = {
  all: (context: string | undefined) => [context ?? '', 'jobs'] as const,
  list: (context: string | undefined) => [context ?? '', 'jobs', 'list'] as const,
  runs: (context: string | undefined, id: string) => [context ?? '', 'jobs', 'runs', id] as const,
};
