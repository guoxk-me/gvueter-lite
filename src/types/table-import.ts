import { z } from 'zod';
export const batchReportSchema = z.object({
  total: z.int(),
  created: z.int(),
  failed: z.int(),
  errors: z.array(
    z.object({ rowNumber: z.int(), field: z.string().optional(), message: z.string() }),
  ),
  credentials: z
    .array(
      z.object({
        username: z.string(),
        temporaryPassword: z.string(),
        tempPasswordExpiresAt: z.string(),
      }),
    )
    .optional(),
});
export type BatchReport = z.infer<typeof batchReportSchema>;
const text = z.string().trim().min(1).max(64);
const optionalText = z.string().trim().max(64).default('');
const enabled = z
  .union([
    z.boolean(),
    z
      .enum(['', 'true', 'false', '1', '0', '是', '否', '启用', '停用'])
      .transform((v) => !['false', '0', '否', '停用'].includes(v)),
  ])
  .default(true);
export const userImportSchema = z.object({
  username: text.regex(/^[\p{L}\p{N}_.@-]+$/u),
  displayName: text,
  roleCode: text,
  departmentCode: optionalText,
  email: z.union([z.email().max(254), z.literal('')]).default(''),
  enabled,
});
export const dictImportSchema = z.object({
  value: text,
  label: text,
  enabled,
  sortOrder: z.coerce.number().int().min(-9999).max(9999).default(0),
  remark: z.string().max(255).default(''),
});
export const projectImportSchema = z.object({
  id: text,
  name: text,
  owner: text,
  department: text,
  isActive: enabled,
});
export interface ImportColumn {
  key: string;
  label: string;
  english: string;
  optional?: boolean;
}
export const userColumns: ImportColumn[] = [
  { key: 'username', label: '用户名', english: 'Username' },
  { key: 'displayName', label: '姓名', english: 'Display name' },
  { key: 'roleCode', label: '角色编码', english: 'Role code' },
  { key: 'departmentCode', label: '部门编码', english: 'Department code', optional: true },
  { key: 'email', label: '邮箱', english: 'Email', optional: true },
  { key: 'enabled', label: '启用', english: 'Enabled', optional: true },
];
export const dictColumns: ImportColumn[] = [
  { key: 'value', label: '键值', english: 'Value' },
  { key: 'label', label: '标签', english: 'Label' },
  { key: 'sortOrder', label: '排序', english: 'Sort order', optional: true },
  { key: 'enabled', label: '启用', english: 'Enabled', optional: true },
  { key: 'remark', label: '备注', english: 'Remark', optional: true },
];
export const projectColumns: ImportColumn[] = [
  { key: 'id', label: '项目编号', english: 'Project ID' },
  { key: 'name', label: '项目名称', english: 'Project name' },
  { key: 'owner', label: '负责人', english: 'Owner' },
  { key: 'department', label: '部门', english: 'Department' },
  { key: 'isActive', label: '启用', english: 'Active', optional: true },
];
