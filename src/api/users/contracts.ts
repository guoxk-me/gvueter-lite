import { z } from 'zod';

export const adminUserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  displayName: z.string().min(1),
  email: z.string().nullable(),
  avatarUrl: z.string().nullish(),
  roleId: z.string().min(1),
  roleCode: z.string().min(1),
  roleName: z.string().min(1),
  departmentId: z.string().nullable().default(null),
  departmentName: z.string().nullable().default(null),
  isSuperAdmin: z.boolean(),
  enabled: z.boolean(),
  mustChangePassword: z.boolean(),
  tempPasswordExpiresAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AdminUser = z.infer<typeof adminUserSchema>;

export const userListResultSchema = z.object({
  records: z.array(adminUserSchema),
  total: z.number().int().nonnegative(),
});

export type UserListResult = z.infer<typeof userListResultSchema>;

export const createUserResultSchema = z.object({
  user: adminUserSchema,
  temporaryPassword: z.string().min(1),
});

export type CreateUserResult = z.infer<typeof createUserResultSchema>;

export const resetPasswordResultSchema = z.object({
  userId: z.string().min(1),
  temporaryPassword: z.string().min(1),
  tempPasswordExpiresAt: z.string(),
});

export type ResetPasswordResult = z.infer<typeof resetPasswordResultSchema>;

export interface UserListQuery {
  keyword?: string;
  enabledOnly?: boolean;
  roleId?: string;
  departmentId?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateUserInput {
  username: string;
  displayName: string;
  email: string | null;
  roleId: string;
  departmentId?: string | null;
  enabled: boolean;
}

export interface UpdateUserInput {
  displayName: string;
  email: string | null;
  roleId: string;
  departmentId?: string | null;
  enabled: boolean;
}
