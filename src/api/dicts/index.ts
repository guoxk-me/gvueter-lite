import { z } from 'zod';
import { apiClient } from '../auth';
import {
  dictItemListSchema,
  dictItemSchema,
  dictOptionSchema,
  dictTypeListSchema,
  dictTypeSchema,
  type CreateDictItemInput,
  type CreateDictTypeInput,
  type DictItem,
  type DictItemList,
  type DictItemListQuery,
  type DictOption,
  type DictType,
  type DictTypeList,
  type DictTypeListQuery,
  type UpdateDictItemInput,
  type UpdateDictTypeInput,
} from './contracts';

export * from './contracts';

const dictOptionsListSchema = z.array(dictOptionSchema);
const deleteResultSchema = z.object({ deleted: z.boolean() });

export async function listDictOptions(code: string, signal?: AbortSignal): Promise<DictOption[]> {
  return apiClient.get(`/dicts/options/${encodeURIComponent(code)}`, {
    schema: dictOptionsListSchema,
    signal,
  });
}

// Reusable query descriptor compatible with TanStack Query & SchemaForm SelectListOptionsSource.
export function createDictOptionsQuery(code: string, contextKey: string) {
  return {
    queryKey: [...dictsQueryKeys.options(contextKey), code] as const,
    queryFn: ({ signal }: { signal?: AbortSignal }) => listDictOptions(code, signal),
    staleTime: 60_000,
  };
}

export async function listDictTypes(
  query: DictTypeListQuery = {},
  signal?: AbortSignal,
): Promise<DictTypeList> {
  return apiClient.get('/dicts/types', {
    schema: dictTypeListSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      enabledOnly: query.enabledOnly ? 'true' : undefined,
    },
    signal,
  });
}

export async function createDictType(input: CreateDictTypeInput): Promise<DictType> {
  return apiClient.post('/dicts/types', input, { schema: dictTypeSchema });
}

export async function updateDictType(id: string, input: UpdateDictTypeInput): Promise<DictType> {
  return apiClient.patch(`/dicts/types/${encodeURIComponent(id)}`, input, {
    schema: dictTypeSchema,
  });
}

export async function deleteDictType(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/dicts/types/${encodeURIComponent(id)}`, {
    schema: deleteResultSchema,
  });
}

export async function listDictItems(
  query: DictItemListQuery,
  signal?: AbortSignal,
): Promise<DictItemList> {
  return apiClient.get(`/dicts/types/${encodeURIComponent(query.dictTypeId)}/items`, {
    schema: dictItemListSchema,
    params: {
      keyword: query.keyword?.trim() || undefined,
      enabledOnly: query.enabledOnly ? 'true' : undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    },
    signal,
  });
}

export async function createDictItem(
  dictTypeId: string,
  input: CreateDictItemInput,
): Promise<DictItem> {
  return apiClient.post(`/dicts/types/${encodeURIComponent(dictTypeId)}/items`, input, {
    schema: dictItemSchema,
  });
}

export async function updateDictItem(
  dictTypeId: string,
  itemId: string,
  input: UpdateDictItemInput,
): Promise<DictItem> {
  return apiClient.patch(
    `/dicts/types/${encodeURIComponent(dictTypeId)}/items/${encodeURIComponent(itemId)}`,
    input,
    { schema: dictItemSchema },
  );
}

export async function deleteDictItem(
  dictTypeId: string,
  itemId: string,
): Promise<{ deleted: boolean }> {
  return apiClient.delete(
    `/dicts/types/${encodeURIComponent(dictTypeId)}/items/${encodeURIComponent(itemId)}`,
    { schema: deleteResultSchema },
  );
}

export const dictsQueryKeys = {
  types: (context: string | undefined) => [context ?? '', 'system-dict-types'] as const,
  items: (context: string | undefined) => [context ?? '', 'system-dict-items'] as const,
  options: (context: string | undefined) => [context ?? '', 'dict-options'] as const,
};
