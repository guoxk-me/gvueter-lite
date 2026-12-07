import { http, HttpResponse } from 'msw/http';
import { dictColorSchema, type DictItem, type DictType } from '@/api/dicts/contracts';
import { mockAccess } from './settings';
import { nowIso, fail, dictTypesStore, dictItemsStore, hydrateDictType, mockBatch } from './state';

export const dictsHandlers = [
  http.post('/api/dicts/types/:typeId/items/import', ({ request, params }) =>
    mockBatch(request, String(params.typeId)),
  ),
  http.get('/api/dicts/options/:code', async ({ params, request }) => {
    const denial = await mockAccess(request);
    if (denial) return denial;
    const type = dictTypesStore.find((t) => t.code === params.code && t.enabled);
    if (!type) return HttpResponse.json({ data: [] });
    const options = dictItemsStore
      .filter((item) => item.dictTypeId === type.id && item.enabled)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ label, value, color, sortOrder, description }) => ({
        label,
        value,
        color,
        sortOrder,
        description,
      }));
    return HttpResponse.json({ data: options });
  }),

  http.get('/api/dicts/types', async ({ request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const enabledOnly =
      url.searchParams.get('enabledOnly') === 'true' || url.searchParams.get('enabledOnly') === '1';
    const filtered = dictTypesStore
      .filter((t) => {
        if (enabledOnly && !t.enabled) return false;
        if (keyword) {
          return `${t.code} ${t.name} ${t.description}`.toLowerCase().includes(keyword);
        }
        return true;
      })
      .map(hydrateDictType);
    return HttpResponse.json({ data: { records: filtered, total: filtered.length } });
  }),

  http.post('/api/dicts/types', async ({ request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!code || !name) {
      return fail(400, 'VALIDATION_FAILED', '字典编码和名称不能为空');
    }
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;
    if (dictTypesStore.some((t) => t.code === code)) {
      return fail(409, 'DICT_TYPE_CODE_EXISTS', '字典编码已存在', { code: '字典编码已存在' });
    }
    const created: Omit<DictType, 'itemCount'> = {
      id: `dict-type-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name,
      description,
      isSystem: false,
      enabled,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    dictTypesStore.push(created);
    return HttpResponse.json({ data: hydrateDictType(created) }, { status: 201 });
  }),

  http.patch('/api/dicts/types/:id', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const index = dictTypesStore.findIndex((t) => t.id === params.id);
    if (index === -1) return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    const body = (await request.json()) as Record<string, unknown>;
    const current = dictTypesStore[index]!;
    const name = typeof body.name === 'string' ? body.name.trim() : current.name;
    if (!name) {
      return fail(400, 'VALIDATION_FAILED', '字典名称不能为空', { name: '字典名称不能为空' });
    }
    const updated: Omit<DictType, 'itemCount'> = {
      ...current,
      name,
      description:
        typeof body.description === 'string' ? body.description.trim() : current.description,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      updatedAt: nowIso(),
    };
    dictTypesStore[index] = updated;
    return HttpResponse.json({ data: hydrateDictType(updated) });
  }),

  http.delete('/api/dicts/types/:id', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const index = dictTypesStore.findIndex((t) => t.id === params.id);
    if (index === -1) return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    const target = dictTypesStore[index]!;
    if (target.isSystem) return fail(403, 'SYSTEM_DICT_PROTECTED', '系统内置字典不可删除');
    if (dictItemsStore.some((item) => item.dictTypeId === target.id)) {
      return fail(409, 'DICT_TYPE_IN_USE', '该字典类型下仍有字典项，请先清空字典项后再删除');
    }
    dictTypesStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),

  http.get('/api/dicts/types/:typeId/items', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const typeId = String(params.typeId);
    if (!dictTypesStore.some((t) => t.id === typeId)) {
      return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    }
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const enabledOnly =
      url.searchParams.get('enabledOnly') === 'true' || url.searchParams.get('enabledOnly') === '1';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 50) || 50),
    );
    const filtered = dictItemsStore
      .filter((item) => {
        if (item.dictTypeId !== typeId) return false;
        if (enabledOnly && !item.enabled) return false;
        if (keyword) {
          return `${item.label} ${item.value} ${item.description}`.toLowerCase().includes(keyword);
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: { records: filtered.slice(start, start + pageSize), total: filtered.length },
    });
  }),

  http.post('/api/dicts/types/:typeId/items', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const typeId = String(params.typeId);
    if (!dictTypesStore.some((t) => t.id === typeId)) {
      return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    }
    const body = (await request.json()) as Record<string, unknown>;
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    const value = typeof body.value === 'string' ? body.value.trim() : '';
    if (!label || !value) {
      return fail(400, 'VALIDATION_FAILED', '字典项标签与键值不能为空');
    }
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const sortOrder = Number.isFinite(Number(body.sortOrder))
      ? Math.trunc(Number(body.sortOrder))
      : 0;
    const parsedColor = dictColorSchema.safeParse(body.color ?? 'default');
    if (!parsedColor.success) {
      return fail(400, 'VALIDATION_FAILED', '无效的标签颜色', { color: '无效的标签颜色' });
    }
    const color = parsedColor.data;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    if (dictItemsStore.some((item) => item.dictTypeId === typeId && item.value === value)) {
      return fail(409, 'DICT_ITEM_VALUE_EXISTS', '同一字典类型下键值已存在', {
        value: '该键值已存在',
      });
    }
    const created: DictItem = {
      id: `dict-item-${crypto.randomUUID().slice(0, 8)}`,
      dictTypeId: typeId,
      label,
      value,
      sortOrder,
      color,
      enabled,
      description,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    dictItemsStore.push(created);
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/dicts/types/:typeId/items/:itemId', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const typeId = String(params.typeId);
    const itemId = String(params.itemId);
    const index = dictItemsStore.findIndex(
      (item) => item.id === itemId && item.dictTypeId === typeId,
    );
    if (index === -1) return fail(404, 'DICT_ITEM_NOT_FOUND', '字典项不存在');
    const current = dictItemsStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const nextLabel = typeof body.label === 'string' ? body.label.trim() : current.label;
    const nextValue = typeof body.value === 'string' ? body.value.trim() : current.value;
    if (!nextLabel || !nextValue) {
      return fail(400, 'VALIDATION_FAILED', '字典项标签与键值不能为空');
    }
    if (
      nextValue !== current.value &&
      dictItemsStore.some((item) => item.dictTypeId === typeId && item.value === nextValue)
    ) {
      return fail(409, 'DICT_ITEM_VALUE_EXISTS', '同一字典类型下键值已存在', {
        value: '该键值已存在',
      });
    }
    const parsedColor =
      body.color === undefined
        ? { success: true as const, data: current.color }
        : dictColorSchema.safeParse(body.color);
    if (!parsedColor.success) {
      return fail(400, 'VALIDATION_FAILED', '无效的标签颜色', { color: '无效的标签颜色' });
    }
    const updated: DictItem = {
      ...current,
      label: nextLabel,
      value: nextValue,
      sortOrder: Number.isFinite(Number(body.sortOrder))
        ? Math.trunc(Number(body.sortOrder))
        : current.sortOrder,
      color: parsedColor.data,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      description:
        typeof body.description === 'string' ? body.description.trim() : current.description,
      updatedAt: nowIso(),
    };
    dictItemsStore[index] = updated;
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/dicts/types/:typeId/items/:itemId', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Dict', 'manage');
    if (denial) return denial;
    const index = dictItemsStore.findIndex(
      (item) => item.id === params.itemId && item.dictTypeId === params.typeId,
    );
    if (index === -1) return fail(404, 'DICT_ITEM_NOT_FOUND', '字典项不存在');
    dictItemsStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),
];
