import { z } from 'zod';

// AI modified: all deletion and session endpoints validate the same acknowledgement shapes.
export const deleteResultSchema = z.object({ deleted: z.boolean() });
export const revokeResultSchema = z.object({ revoked: z.boolean() });
export const revokeCountResultSchema = z.object({ revokedCount: z.number().int().nonnegative() });
