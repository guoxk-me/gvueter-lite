import { z } from 'zod';
import { permissionGrantSchema } from '../auth/contracts';

export const permissionCatalogItemSchema = z.object({
  key: z.string().min(1),
  action: z.string().min(1),
  subject: z.string().min(1),
  label: z.string().min(1),
  group: z.string().min(1),
});

export type PermissionCatalogItem = z.infer<typeof permissionCatalogItemSchema>;

export const roleRecordSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  isSystem: z.boolean(),
  permissions: z.array(permissionGrantSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type RoleRecord = z.infer<typeof roleRecordSchema>;

export const roleListResultSchema = z.object({
  records: z.array(roleRecordSchema),
  total: z.number().int().nonnegative(),
});

export type RoleListResult = z.infer<typeof roleListResultSchema>;

export interface RoleListQuery {
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateRoleInput {
  code: string;
  name: string;
  description: string;
  permissions: readonly string[];
}

export interface UpdateRoleInput {
  name: string;
  description: string;
  permissions: readonly string[];
}
