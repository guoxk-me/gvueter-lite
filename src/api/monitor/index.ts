import { z } from 'zod';
import { apiClient } from '../auth';
const count = z.number().int().nonnegative();
const schema = z.object({
  capturedAt: z.iso.datetime(),
  runtime: z.object({
    nodeVersion: z.string(),
    platform: z.string(),
    arch: z.string(),
    pid: count,
    uptimeSeconds: z.number().nonnegative(),
  }),
  memory: z.object({
    rssBytes: count,
    heapUsedBytes: count,
    heapTotalBytes: count,
    systemTotalBytes: count,
    systemFreeBytes: count,
  }),
  cpu: z.object({ cores: count, loadAverage: z.tuple([z.number(), z.number(), z.number()]) }),
  database: z.object({
    status: z.literal('up'),
    latencyMs: z.number().nonnegative(),
    version: z.string(),
    databaseSizeBytes: count,
    activeConnections: count,
    tables: z.object({
      users: count,
      roles: count,
      activeSessions: count,
      auditLogs: count,
      storedFiles: count,
      departments: count,
    }),
  }),
  storage: z.object({ driver: z.enum(['local', 's3']), maxFileSizeMb: z.number().positive() }),
});
export const getSystemMonitor = (signal?: AbortSignal) =>
  apiClient.get('/system/monitor', { schema, signal });
