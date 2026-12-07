import { monitorSnapshotSchema } from './contracts';
export * from './contracts';
import { apiClient } from '../client';
export const getSystemMonitor = (signal?: AbortSignal) =>
  apiClient.get('/system/monitor', { schema: monitorSnapshotSchema, signal });

export const monitorQueryKeys = {
  snapshot: (context: string | undefined) => [context ?? '', 'system-monitor'] as const,
};
