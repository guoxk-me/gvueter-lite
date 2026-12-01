import { z } from 'zod';
const count = z.int().nonnegative();
const distribution = z.object({ category: z.string(), count });
export const overviewSchema = z.object({
  scope: z.enum(['global', 'personal']),
  activityTrend: z.array(z.object({ date: z.iso.date(), logins: count, operations: count })),
  roleDistribution: z.array(z.object({ roleCode: z.string(), roleName: z.string(), count })),
  actionBreakdown: z.array(distribution),
  deviceDistribution: z.array(distribution),
});
export type ActivityDay = z.infer<typeof overviewSchema>['activityTrend'][number];
export type Distribution = z.infer<typeof distribution>;
