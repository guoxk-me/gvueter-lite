import { apiClient } from '../client';
import { batchReportSchema, type userImportSchema, type dictImportSchema } from './contracts';
import type { z } from 'zod';
export * from './contracts';
export const importUsers = (rows: (z.output<typeof userImportSchema> & { rowNumber: number })[]) =>
  apiClient.post('/users/import', { rows }, { schema: batchReportSchema, timeout: 120000 });
export const importDictItems = (
  id: string,
  rows: (z.output<typeof dictImportSchema> & { rowNumber: number })[],
) =>
  apiClient.post(
    '/dicts/types/' + encodeURIComponent(id) + '/items/import',
    { rows },
    { schema: batchReportSchema, timeout: 120000 },
  );
