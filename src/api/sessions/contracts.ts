import { z } from 'zod';
import { authSessionSummarySchema } from '../auth/contracts';

export const adminSessionSchema = authSessionSummarySchema.extend({
  userId: z.string().min(1),
  username: z.string().min(1),
  displayName: z.string().min(1),
  roleName: z.string(),
  isSuperAdmin: z.boolean(),
});

export type AdminSession = z.infer<typeof adminSessionSchema>;

export const adminSessionListSchema = z.object({
  records: z.array(adminSessionSchema),
  total: z.number().int().nonnegative(),
});

export type AdminSessionList = z.infer<typeof adminSessionListSchema>;

export interface AdminSessionListQuery {
  keyword?: string;
  page?: number;
  pageSize?: number;
}
