import { z } from 'zod';
const account = z.object({
  userId: z.string(),
  username: z.string(),
  locked: z.boolean(),
  failedCount: z.number(),
  lastFailedAt: z.string(),
  lastIpAddress: z.string(),
  unlocksAt: z.string().nullable(),
});
export const loginSecuritySchema = z.object({
  accounts: z.array(account),
  threshold: z.number(),
  lockedAccounts: z.number(),
  sourceIps: z.number(),
  failedAttempts: z.number(),
});
export const unlockResultSchema = z.object({ unlocked: z.boolean() });
