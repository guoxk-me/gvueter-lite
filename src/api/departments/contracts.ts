import { z } from 'zod';

export interface DepartmentRecord {
  id: string;
  parentId: string | null;
  code: string;
  name: string;
  leaderName: string;
  sortOrder: number;
  enabled: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentTreeNode extends DepartmentRecord {
  userCount: number;
  children: DepartmentTreeNode[];
}

export const departmentRecordSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().nullable(),
  code: z.string().min(1),
  name: z.string().min(1),
  leaderName: z.string(),
  sortOrder: z.number().int(),
  enabled: z.boolean(),
  description: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const departmentTreeNodeSchema: z.ZodType<DepartmentTreeNode> = z.lazy(() =>
  departmentRecordSchema.extend({
    userCount: z.number().int().nonnegative(),
    children: z.array(departmentTreeNodeSchema),
  }),
);

export const departmentTreeListSchema = z.array(departmentTreeNodeSchema);

export interface CreateDepartmentInput {
  parentId: string | null;
  code: string;
  name: string;
  leaderName: string;
  sortOrder: number;
  enabled: boolean;
  description: string;
}

export interface UpdateDepartmentInput {
  parentId: string | null;
  name: string;
  leaderName: string;
  sortOrder: number;
  enabled: boolean;
  description: string;
}

export interface DepartmentTreeSelectOption {
  readonly label: string;
  readonly value: string;
  readonly disabled?: boolean;
  readonly children?: readonly DepartmentTreeSelectOption[];
}
