import { z } from 'zod';
import { apiClient } from '../auth';
import { userListResultSchema, type UserListResult } from '../users/contracts';
import {
  departmentRecordSchema,
  departmentTreeListSchema,
  type CreateDepartmentInput,
  type DepartmentRecord,
  type DepartmentTreeNode,
  type DepartmentTreeSelectOption,
  type UpdateDepartmentInput,
} from './contracts';

export * from './contracts';

const deleteResultSchema = z.object({ deleted: z.boolean() });

export async function listDepartmentTree(
  options: { includeDisabled?: boolean } = {},
  signal?: AbortSignal,
): Promise<DepartmentTreeNode[]> {
  return apiClient.get('/departments/tree', {
    schema: departmentTreeListSchema,
    params: {
      includeDisabled: options.includeDisabled ? '1' : undefined,
    },
    signal,
  });
}

export async function listDepartmentMembers(
  departmentId: string,
  query: { keyword?: string; page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<UserListResult> {
  return apiClient.get(`/departments/${encodeURIComponent(departmentId)}/users`, {
    schema: userListResultSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

export async function createDepartment(input: CreateDepartmentInput): Promise<DepartmentRecord> {
  return apiClient.post('/departments', input, { schema: departmentRecordSchema });
}

export async function updateDepartment(
  id: string,
  input: UpdateDepartmentInput,
): Promise<DepartmentRecord> {
  return apiClient.patch(`/departments/${encodeURIComponent(id)}`, input, {
    schema: departmentRecordSchema,
  });
}

export async function deleteDepartment(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/departments/${encodeURIComponent(id)}`, {
    schema: deleteResultSchema,
  });
}

export function collectSubtreeIds(node: DepartmentTreeNode): Set<string> {
  const result = new Set<string>([node.id]);
  for (const child of node.children) {
    for (const id of collectSubtreeIds(child)) {
      result.add(id);
    }
  }
  return result;
}

export function toDepartmentTreeOptions(
  nodes: readonly DepartmentTreeNode[],
  disabledIds?: ReadonlySet<string>,
): readonly DepartmentTreeSelectOption[] {
  return nodes.map((node) => ({
    label: node.name,
    value: node.id,
    disabled: disabledIds?.has(node.id) ?? false,
    children: node.children.length
      ? toDepartmentTreeOptions(node.children, disabledIds)
      : undefined,
  }));
}
