import { z } from 'zod';
export const dataScopes = ['all', 'dept_and_sub', 'dept', 'self', 'custom'] as const;
export const dataScopeSchema = z.enum(dataScopes);
export type DataScope = z.infer<typeof dataScopeSchema>;
