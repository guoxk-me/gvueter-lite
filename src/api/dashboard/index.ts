import { apiClient } from '../auth';
import { overviewSchema } from '@/types/dashboard';
export const getDashboardOverview = (days: number, signal?: AbortSignal) =>
  apiClient.get('/dashboard/overview', { params: { days }, signal, schema: overviewSchema });
