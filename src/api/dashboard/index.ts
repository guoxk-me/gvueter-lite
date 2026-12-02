import { apiClient } from '../auth';
import { overviewSchema } from './contracts';
export const getDashboardOverview = (days: number, signal?: AbortSignal) =>
  apiClient.get('/dashboard/overview', { params: { days }, signal, schema: overviewSchema });

export * from './contracts';

export const dashboardQueryKeys = {
  overview: (context: string | undefined) => [context ?? '', 'dashboard-overview'] as const,
  users: (context: string | undefined) => [context ?? '', 'dashboard-users-total'] as const,
  enabledUsers: (context: string | undefined) =>
    [context ?? '', 'dashboard-users-enabled'] as const,
  roles: (context: string | undefined) => [context ?? '', 'dashboard-roles-total'] as const,
};
