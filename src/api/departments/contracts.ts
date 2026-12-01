import { z } from 'zod';

export interface DepartmentLeaderSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface DepartmentRecord {
  id: string;
  parentId: string | null;
  code: string;
  name: string;
  leaderUserId?: string | null;
  leaderName: string;
  leader?: DepartmentLeaderSummary | null;
  sortOrder: number;
  enabled: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentTreeNode extends DepartmentRecord {
  leader?: DepartmentLeaderSummary | null;
  userCount: number;
  totalUserCount?: number;
  children: DepartmentTreeNode[];
}

export const departmentLeaderSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
});

export const departmentRecordSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().nullable(),
  code: z.string().min(1),
  name: z.string().min(1),
  leaderUserId: z.string().nullish(),
  leaderName: z.string(),
  leader: departmentLeaderSchema.nullish(),
  sortOrder: z.number().int(),
  enabled: z.boolean(),
  description: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const departmentTreeNodeSchema: z.ZodType<DepartmentTreeNode> = z.lazy(() =>
  departmentRecordSchema.extend({
    userCount: z.number().int().nonnegative(),
    totalUserCount: z.number().int().nonnegative().optional(),
    children: z.array(departmentTreeNodeSchema),
  }),
);

export const departmentTreeListSchema = z.array(departmentTreeNodeSchema);

export interface CreateDepartmentInput {
  parentId: string | null;
  code: string;
  name: string;
  leaderUserId?: string | null;
  leaderName: string;
  sortOrder: number;
  enabled: boolean;
  description: string;
}

export interface UpdateDepartmentInput {
  parentId: string | null;
  name: string;
  leaderUserId?: string | null;
  leaderName: string;
  sortOrder: number;
  enabled: boolean;
  description: string;
}

export type DepartmentReorderDirection = 'up' | 'down';

export interface TransferDepartmentMembersInput {
  userIds: readonly string[];
  targetDepartmentId: string | null;
}

export const transferDepartmentMembersResultSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
  targetDepartmentId: z.string().nullable(),
  targetDepartmentName: z.string().nullable(),
});

export type TransferDepartmentMembersResult = z.infer<typeof transferDepartmentMembersResultSchema>;

export interface DepartmentTreeSelectOption {
  readonly label: string;
  readonly value: string;
  readonly disabled?: boolean;
  readonly children?: readonly DepartmentTreeSelectOption[];
}
