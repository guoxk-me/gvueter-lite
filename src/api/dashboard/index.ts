import { apiClient } from '../client';
import { overviewSchema } from './contracts';
export const getDashboardOverview = (days: number, signal?: AbortSignal) =>
  apiClient.get('/dashboard/overview', { params: { days }, signal, schema: overviewSchema });

export * from './contracts';

export const dashboardQueryKeys = {
  overview: (context: string | undefined) => [context ?? '', 'dashboard-overview'] as const,
};
