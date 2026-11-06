import { z } from 'zod';
// AI modified: failure scenarios belong to development mocks, not the contact API contract.
export type Scenario =
  | 'normal'
  | 'read-failure'
  | 'save-rejected'
  | 'refresh-failure'
  | 'unknown'
  | 'unknown-pending'
  | 'slow-save';
export const scenarioSchema = z.enum([
  'normal',
  'read-failure',
  'save-rejected',
  'refresh-failure',
  'unknown',
  'unknown-pending',
  'slow-save',
]);
