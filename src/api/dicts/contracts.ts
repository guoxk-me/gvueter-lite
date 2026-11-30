import { z } from 'zod';

export const DICT_COLORS = [
  'default',
  'secondary',
  'outline',
  'destructive',
  'success',
  'warning',
] as const;

export const dictColorSchema = z.enum(DICT_COLORS);
export type DictColor = z.infer<typeof dictColorSchema>;

export const dictTypeSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  isSystem: z.boolean(),
  enabled: z.boolean(),
  itemCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type DictType = z.infer<typeof dictTypeSchema>;

export const dictTypeListSchema = z.object({
  records: z.array(dictTypeSchema),
  total: z.number().int().nonnegative(),
});

export type DictTypeList = z.infer<typeof dictTypeListSchema>;

export const dictItemSchema = z.object({
  id: z.string().min(1),
  dictTypeId: z.string().min(1),
  label: z.string().min(1),
  value: z.string().min(1),
  sortOrder: z.number().int(),
  color: dictColorSchema,
  enabled: z.boolean(),
  description: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type DictItem = z.infer<typeof dictItemSchema>;

export const dictItemListSchema = z.object({
  records: z.array(dictItemSchema),
  total: z.number().int().nonnegative(),
});

export type DictItemList = z.infer<typeof dictItemListSchema>;

export const dictOptionSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  color: dictColorSchema,
  sortOrder: z.number().int(),
  description: z.string(),
});

export type DictOption = z.infer<typeof dictOptionSchema>;

export interface DictTypeListQuery {
  keyword?: string;
  enabledOnly?: boolean;
}

export interface CreateDictTypeInput {
  code: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface UpdateDictTypeInput {
  name: string;
  description: string;
  enabled: boolean;
}

export interface DictItemListQuery {
  dictTypeId: string;
  keyword?: string;
  enabledOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CreateDictItemInput {
  label: string;
  value: string;
  sortOrder: number;
  color: DictColor;
  enabled: boolean;
  description: string;
}

export interface UpdateDictItemInput {
  label: string;
  value: string;
  sortOrder: number;
  color: DictColor;
  enabled: boolean;
  description: string;
}
