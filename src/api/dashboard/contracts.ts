import type { ActivityDay, Distribution } from '@/types/dashboard';
import { z } from 'zod';
const count = z.int().nonnegative();
const distribution = z.object({ category: z.string(), count }) satisfies z.ZodType<Distribution>;
const activityDay = z.object({
  date: z.iso.date(),
  logins: count,
  operations: count,
}) satisfies z.ZodType<ActivityDay>;
export const overviewSchema = z.object({
  scope: z.enum(['global', 'personal']),
  activityTrend: z.array(activityDay),
  roleDistribution: z.array(z.object({ roleCode: z.string(), roleName: z.string(), count })),
  actionBreakdown: z.array(distribution),
  deviceDistribution: z.array(distribution),
});
export type { ActivityDay, Distribution };
