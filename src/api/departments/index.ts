import { deleteResultSchema } from '../shared/results';
import { apiClient } from '../client';
import { userListResultSchema, type UserListResult } from '../users/contracts';
import {
  departmentRecordSchema,
  departmentTreeListSchema,
  transferDepartmentMembersResultSchema,
  type CreateDepartmentInput,
  type DepartmentRecord,
  type DepartmentReorderDirection,
  type DepartmentTreeNode,
  type DepartmentTreeSelectOption,
  type TransferDepartmentMembersInput,
  type TransferDepartmentMembersResult,
  type UpdateDepartmentInput,
} from './contracts';

export * from './contracts';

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
  query: { keyword?: string; includeChildren?: boolean; page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<UserListResult> {
  return apiClient.get(`/departments/${encodeURIComponent(departmentId)}/users`, {
    schema: userListResultSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      includeChildren:
        query.includeChildren === undefined ? undefined : query.includeChildren ? '1' : '0',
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
  input: UpdateDepartmentInput | Pick<UpdateDepartmentInput, 'parentId'>,
): Promise<DepartmentRecord> {
  return apiClient.patch(`/departments/${encodeURIComponent(id)}`, input, {
    schema: departmentRecordSchema,
  });
}

export async function reorderDepartment(
  id: string,
  direction: DepartmentReorderDirection,
): Promise<DepartmentRecord> {
  return apiClient.patch(
    `/departments/${encodeURIComponent(id)}/reorder`,
    { direction },
    { schema: departmentRecordSchema },
  );
}

export async function transferDepartmentMembers(
  input: TransferDepartmentMembersInput,
): Promise<TransferDepartmentMembersResult> {
  return apiClient.post('/departments/members/transfer', input, {
    schema: transferDepartmentMembersResultSchema,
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

export const departmentsQueryKeys = {
  tree: (context: string | undefined) => [context ?? '', 'departments-tree'] as const,
  // AI modified: nest under departments-tree so department mutations automatically invalidate the role picker.
  roleTree: (context: string | undefined) => [context ?? '', 'departments-tree', 'role'] as const,
  members: (context: string | undefined) => [context ?? '', 'department-members'] as const,
  unassigned: (context: string | undefined) =>
    [context ?? '', 'departments-unassigned-count'] as const,
  candidates: (context: string | undefined) =>
    [context ?? '', 'department-member-candidates'] as const,
  leaders: (context: string | undefined) => [context ?? '', 'department-leader-options'] as const,
};
