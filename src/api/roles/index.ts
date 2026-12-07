import { deleteResultSchema } from '../shared/results';
import { z } from 'zod';
import { apiClient } from '../client';
import {
  permissionCatalogItemSchema,
  roleListResultSchema,
  roleRecordSchema,
  type CreateRoleInput,
  type PermissionCatalogItem,
  type RoleListQuery,
  type RoleListResult,
  type RoleRecord,
  type UpdateRoleInput,
} from './contracts';

export * from './contracts';

const permissionCatalogListSchema = z.array(permissionCatalogItemSchema);

export async function listPermissionCatalog(
  signal?: AbortSignal,
): Promise<PermissionCatalogItem[]> {
  return apiClient.get('/roles/permissions', {
    schema: permissionCatalogListSchema,
    signal,
  });
}

export async function listRoles(
  query: RoleListQuery = {},
  signal?: AbortSignal,
): Promise<RoleListResult> {
  return apiClient.get('/roles', {
    schema: roleListResultSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

export async function getRole(id: string, signal?: AbortSignal): Promise<RoleRecord> {
  return apiClient.get(`/roles/${encodeURIComponent(id)}`, {
    schema: roleRecordSchema,
    signal,
  });
}

export async function createRole(input: CreateRoleInput): Promise<RoleRecord> {
  return apiClient.post('/roles', input, { schema: roleRecordSchema });
}

export async function updateRole(id: string, input: UpdateRoleInput): Promise<RoleRecord> {
  return apiClient.patch(`/roles/${encodeURIComponent(id)}`, input, {
    schema: roleRecordSchema,
  });
}

export async function deleteRole(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/roles/${encodeURIComponent(id)}`, {
    schema: deleteResultSchema,
  });
}

export const rolesQueryKeys = {
  list: (context: string | undefined) => [context ?? '', 'system-roles'] as const,
  // AI modified: list writes also invalidate dashboard counts for the same account.
  total: (context: string | undefined) => [...rolesQueryKeys.list(context), 'total'] as const,
  options: (context: string | undefined) => [context ?? '', 'system-roles-options'] as const,
  permissions: (context: string | undefined) => [context ?? '', 'permission-catalog'] as const,
};
