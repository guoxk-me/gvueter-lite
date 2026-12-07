import type { DataScope } from '../../types/data-scope.js';
import { z } from 'zod';
export const dataScopes = [
  'all',
  'dept_and_sub',
  'dept',
  'self',
  'custom',
] as const satisfies readonly DataScope[];
export const dataScopeSchema = z.enum(dataScopes);
export type { DataScope };
