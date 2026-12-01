import { apiClient } from '../auth';
import { settingsResponseSchema, siteSchema, type SystemSettings } from '@/types/system-settings';
export * from '@/types/system-settings';
export const getPublicSettings = (signal?: AbortSignal) =>
  apiClient.get('/settings/public', { schema: siteSchema, signal });
export const getSystemSettings = (signal?: AbortSignal) =>
  apiClient.get('/settings', { schema: settingsResponseSchema, signal });
export const updateSystemSettings = (settings: SystemSettings) =>
  apiClient.put('/settings', settings, { schema: settingsResponseSchema });
