import { apiClient } from '../client';
import {
  settingsResponseSchema,
  publicSettingsSchema,
  type SettingsChanges,
  type SystemSettings,
} from './contracts';
export * from './contracts';
// AI modified: old clients keep their original response shape during a rolling upgrade.
const params = { include: 'watermark' };
export const getPublicSettings = (signal?: AbortSignal) =>
  apiClient.get('/settings/public', { schema: publicSettingsSchema, signal, params });
export const getSystemSettings = (signal?: AbortSignal) =>
  apiClient.get('/settings', { schema: settingsResponseSchema, signal, params });
export const updateSystemSettings = (settings: SystemSettings) =>
  apiClient.put('/settings', settings, { schema: settingsResponseSchema, params });

export const editSystemSettings = (changes: SettingsChanges) =>
  apiClient.patch('/settings', changes, { schema: settingsResponseSchema, params });

export const settingsQueryKeys = {
  publicSite: (context: string | undefined) => [context ?? '', 'public-settings'] as const,
  settings: (context: string | undefined) => [context ?? '', 'settings'] as const,
};
