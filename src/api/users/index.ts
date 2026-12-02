import { z } from 'zod';
import { apiClient } from '../auth';
import {
  adminUserSchema,
  createUserResultSchema,
  resetPasswordResultSchema,
  userListResultSchema,
  type AdminUser,
  type CreateUserInput,
  type CreateUserResult,
  type ResetPasswordResult,
  type UpdateUserInput,
  type UserListQuery,
  type UserListResult,
} from './contracts';

export * from './contracts';

const deleteUserResultSchema = z.object({ deleted: z.boolean() });

export async function listUsers(
  query: UserListQuery = {},
  signal?: AbortSignal,
): Promise<UserListResult> {
  return apiClient.get('/users', {
    schema: userListResultSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      enabledOnly: query.enabledOnly ? 'true' : undefined,
      roleId: query.roleId?.trim() || undefined,
      departmentId: query.departmentId?.trim() || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

export async function getUser(id: string, signal?: AbortSignal): Promise<AdminUser> {
  return apiClient.get(`/users/${encodeURIComponent(id)}`, {
    schema: adminUserSchema,
    signal,
  });
}

export async function createUser(input: CreateUserInput): Promise<CreateUserResult> {
  return apiClient.post('/users', input, { schema: createUserResultSchema });
}

export async function updateUser(id: string, input: UpdateUserInput): Promise<AdminUser> {
  return apiClient.patch(`/users/${encodeURIComponent(id)}`, input, {
    schema: adminUserSchema,
  });
}

export async function resetUserPassword(id: string): Promise<ResetPasswordResult> {
  return apiClient.post(
    `/users/${encodeURIComponent(id)}/reset-password`,
    {},
    { schema: resetPasswordResultSchema },
  );
}

export async function deleteUser(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/users/${encodeURIComponent(id)}`, {
    schema: deleteUserResultSchema,
  });
}

export const usersQueryKeys = {
  list: (context: string | undefined) => [context ?? '', 'system-users'] as const,
};
