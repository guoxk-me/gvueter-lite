import { z } from 'zod';
import type { ImportColumn } from '@/types/table-import';
const text = z.string().trim().min(1).max(64);
const enabled = z
  .union([
    z.boolean(),
    z
      .enum(['', 'true', 'false', '1', '0', '是', '否', '启用', '停用'])
      .transform((v) => !['false', '0', '否', '停用'].includes(v)),
  ])
  .default(true);
export const projectImportSchema = z.object({
  id: text,
  name: text,
  owner: text,
  department: text,
  isActive: enabled,
});
export const projectColumns: ImportColumn[] = [
  { key: 'id', label: '项目编号', english: 'Project ID' },
  { key: 'name', label: '项目名称', english: 'Project name' },
  { key: 'owner', label: '负责人', english: 'Owner' },
  { key: 'department', label: '部门', english: 'Department' },
  { key: 'isActive', label: '启用', english: 'Active', optional: true },
];
