import { afterEach, expect, test, vi } from 'vite-plus/test';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, KeepAlive, shallowRef } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createQueryRuntime, queryRuntimeKey } from '@/query/runtime';
import DataTable from './DataTable.vue';
import {
  urlBooleanCodec,
  urlDateCodec,
  urlDateRangeCodec,
  urlDelimitedEnumCodec,
  urlEnumCodec,
  urlNumberRangeCodec,
  urlStringArrayCodec,
  urlStringCodec,
  useTableUrlSync,
} from './use-table-url-sync';
import type { TableRequest } from './types';

interface Search {
  keyword: string;
  activeOnly: boolean;
  status: string;
  localOnly: string;
}

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

async function settled() {
  await flushPromises();
  await flushPromises();
}

async function mountWithRouter(initialUrl: string) {
  const read = vi.fn(async (request: TableRequest<Search, undefined>) => ({
    records: [{ id: `row-${request.page}`, name: request.search.keyword || 'default' }],
    total: 60,
  }));
  const defaults: Search = { keyword: '', activeOnly: false, status: '', localOnly: '' };
  const TablePage = defineComponent({
    name: 'SyncedTablePage',
    setup() {
      const urlSync = useTableUrlSync<Search>({
        searchDefaults: defaults,
        fields: {
          keyword: urlStringCodec,
          activeOnly: urlBooleanCodec,
          status: urlEnumCodec(['open', 'closed'] as const),
        },
        sortableFields: ['name'],
        pageSizeOptions: [10, 20, 50],
        defaultPageSize: 20,
      });
      return () =>
        h(DataTable as never, {
          tableId: 'url-sync-table',
          urlSync,
          searchDefaults: defaults,
          searchFields: [
            { name: 'keyword', label: '关键词', control: 'input' },
            { name: 'activeOnly', label: '仅启用', control: 'switch' },
            { name: 'status', label: '状态', control: 'input' },
            { name: 'localOnly', label: '本地筛选', control: 'input' },
          ],
          columns: [{ id: 'name', title: '名称', field: 'name', sortField: 'name' }],
          query: (request: TableRequest<Search, undefined>) => ({
            queryKey: ['url-sync', request],
            queryFn: () => read(request),
          }),
        });
    },
  });
  const OtherPage = defineComponent({
    name: 'OtherPage',
    setup: () => () => h('div', { 'data-other': 'true' }, 'other'),
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/list', name: 'list', component: TablePage },
      { path: '/other', name: 'other', component: OtherPage },
    ],
  });
  await router.push(initialUrl);
  await router.isReady();

  const runtime = createQueryRuntime({
    identity: shallowRef({ accountId: 'a', context: 'a1' }),
    notify: vi.fn(),
  });
  const Shell = defineComponent({
    setup() {
      return () =>
        h(KeepAlive, null, {
          default: () =>
            h(router.currentRoute.value.name === 'list' ? TablePage : OtherPage, {
              key: String(router.currentRoute.value.name),
            }),
        });
    },
  });
  const wrapper = mount(Shell, {
    global: {
      provide: { [queryRuntimeKey as symbol]: runtime },
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.client }]],
    },
  });
  cleanups.push(() => {
    wrapper.unmount();
    runtime.dispose();
  });
  await settled();
  return { wrapper, router, read };
}

test('useTableUrlSync parses allowlisted params, falls back invalid values, and preserves unrelated params', async () => {
  const { wrapper, router, read } = await mountWithRouter(
    '/list?keyword=alpha&activeOnly=1&status=invalid&page=2&pageSize=999&sort=name:desc&utm=keep',
  );
  // Invalid status/pageSize fall back to defaults; valid params apply immediately on initial fetch
  expect(read.mock.calls[0]?.[0]).toMatchObject({
    search: { keyword: 'alpha', activeOnly: true, status: '', localOnly: '' },
    page: 2,
    pageSize: 20,
    sort: { field: 'name', direction: 'desc' },
  });
  const inputs = wrapper.findAll('input');
  expect((inputs[0]!.element as HTMLInputElement).value).toBe('alpha');

  // Submitting new search updates URL via replace and keeps unrelated ?utm=keep
  await inputs[0]!.setValue('beta');
  await wrapper.get('form').trigger('submit');
  await settled();
  expect(router.currentRoute.value.query).toEqual({
    keyword: 'beta',
    activeOnly: '1',
    sort: 'name:desc',
    utm: 'keep',
  });

  // Reset restores defaults and clears synced params while keeping ?utm=keep
  await wrapper
    .findAll('button')
    .find((b) => b.text() === '重置')!
    .trigger('click');
  await settled();
  expect(router.currentRoute.value.query).toEqual({
    sort: 'name:desc',
    utm: 'keep',
  });
});

test('useTableUrlSync syncs external navigation without overwriting undeclared drafts and isolates inactive KeepAlive tabs', async () => {
  const { wrapper, router, read } = await mountWithRouter('/list');
  const inputs = wrapper.findAll('input');
  // Type an undeclared draft field
  await inputs[2]!.setValue('unsynced-draft');

  // External navigation changes synced keyword and page; undeclared draft survives
  await router.push('/list?keyword=shared&page=3');
  await settled();
  expect(read.mock.lastCall?.[0]).toMatchObject({
    search: { keyword: 'shared', activeOnly: false, status: '', localOnly: '' },
    page: 3,
  });
  expect((wrapper.findAll('input')[0]!.element as HTMLInputElement).value).toBe('shared');
  expect((wrapper.findAll('input')[2]!.element as HTMLInputElement).value).toBe('unsynced-draft');

  // Switch to another tab with same-named query params; deactivated table must ignore them
  const callsBeforeLeave = read.mock.calls.length;
  await router.push('/other?keyword=other-page&page=5');
  await settled();
  expect(read).toHaveBeenCalledTimes(callsBeforeLeave);
  expect(router.currentRoute.value.fullPath).toBe('/other?keyword=other-page&page=5');

  // Reactivating with unchanged effective query preserves existing state and draft
  await router.push('/list?keyword=shared&page=3');
  await settled();
  expect((wrapper.findAll('input')[2]!.element as HTMLInputElement).value).toBe('unsynced-draft');
});

test('useTableUrlSync preserves explicit cleared/false overrides against non-empty defaults and keeps unmanaged pagination/sort intact', async () => {
  interface DefaultsSearch {
    keyword: string;
    activeOnly: boolean;
    status: string;
  }
  const read = vi.fn(async (request: TableRequest<DefaultsSearch, undefined>) => ({
    records: [{ id: `row-${request.page}`, name: request.search.keyword || 'empty' }],
    total: 40,
  }));
  const defaults: DefaultsSearch = { keyword: 'init', activeOnly: true, status: 'open' };
  const PageComp = defineComponent({
    setup() {
      const urlSync = useTableUrlSync<DefaultsSearch>({
        searchDefaults: defaults,
        fields: {
          keyword: urlStringCodec,
          activeOnly: urlBooleanCodec,
          status: urlEnumCodec(['open', 'closed'] as const),
        },
        syncPagination: false,
      });
      return () =>
        h(DataTable as never, {
          tableId: 'non-empty-defaults',
          urlSync,
          pageSize: 10,
          pageSizeOptions: [10, 20],
          searchDefaults: defaults,
          searchFields: [
            { name: 'keyword', label: '关键词', control: 'input' },
            { name: 'activeOnly', label: '仅启用', control: 'switch' },
            { name: 'status', label: '状态', control: 'input' },
          ],
          columns: [{ id: 'name', title: '名称', field: 'name', sortField: 'name' }],
          query: (request: TableRequest<DefaultsSearch, undefined>) => ({
            queryKey: ['non-empty-defaults', request],
            queryFn: () => read(request),
          }),
        });
    },
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/items', name: 'items', component: PageComp }],
  });
  await router.push('/items?keyword=&activeOnly=0&status=');
  await router.isReady();
  const runtime = createQueryRuntime({
    identity: shallowRef({ accountId: 'a', context: 'a1' }),
    notify: vi.fn(),
  });
  const wrapper = mount(PageComp, {
    global: {
      provide: { [queryRuntimeKey as symbol]: runtime },
      plugins: [router, [VueQueryPlugin, { queryClient: runtime.client }]],
    },
  });
  cleanups.push(() => {
    wrapper.unmount();
    runtime.dispose();
  });
  await settled();

  // Explicit empty string & false overrides are parsed instead of reverting to defaults,
  // and pageSize stays at the table's own 10 when syncPagination is false.
  expect(read.mock.calls[0]?.[0]).toMatchObject({
    search: { keyword: '', activeOnly: false, status: '' },
    page: 1,
    pageSize: 10,
  });

  // Sort locally (sort URL sync is disabled), then trigger an external search URL update: local sort must survive.
  await wrapper.get('th[data-column="name"] button').trigger('click');
  await settled();
  expect(read.mock.lastCall?.[0]?.sort).toEqual({ field: 'name', direction: 'asc' });

  await router.push('/items?keyword=next&activeOnly=0&status=');
  await settled();
  expect(read.mock.lastCall?.[0]).toMatchObject({
    search: { keyword: 'next', activeOnly: false, status: '' },
    page: 1,
    pageSize: 10,
    sort: { field: 'name', direction: 'asc' },
  });

  // Clearing keyword back to '' serializes explicit keyword='' in URL so reload won't restore 'init'.
  await wrapper.get('input[id$="-keyword"]').setValue('');
  await wrapper.get('form').trigger('submit');
  await settled();
  expect(router.currentRoute.value.query).toEqual({
    keyword: '',
    activeOnly: '0',
    status: '',
  });
});

test('extended URL codecs validate and round-trip arrays, delimited enums, dates, date ranges and number ranges', () => {
  const tagsCodec = urlStringArrayCodec(['a', 'b', 'c'] as const);
  expect(tagsCodec.parse('c,a,invalid,a')).toEqual(['a', 'c']);
  expect(tagsCodec.parse('')).toEqual([]);
  expect(tagsCodec.serialize?.(['a', 'c'])).toBe('a,c');

  const paymentCodec = urlDelimitedEnumCodec(['未收款', '部分收款', '已结清'] as const);
  expect(paymentCodec.parse('已结清,未收款,非法')).toBe('未收款、已结清');
  expect(paymentCodec.parse('')).toBe('');
  expect(paymentCodec.serialize?.('未收款、已结清')).toBe('未收款,已结清');

  expect(urlDateCodec.parse('2026-11-16')).toBe('2026-11-16');
  expect(urlDateCodec.parse('2026-02-30')).toBeUndefined();
  expect(urlDateCodec.parse('')).toBe('');

  expect(urlDateRangeCodec.parse('2026-11-10~2026-11-12')).toBe('2026-11-10 至 2026-11-12');
  expect(urlDateRangeCodec.parse('2026-11-12~2026-11-10')).toBeUndefined();
  expect(urlDateRangeCodec.parse('2026-02-30~2026-11-12')).toBeUndefined();
  expect(urlDateRangeCodec.serialize?.('2026-11-10 至 2026-11-12')).toBe('2026-11-10~2026-11-12');

  expect(urlNumberRangeCodec.parse('1000~5000')).toEqual({ min: 1000, max: 5000 });
  expect(urlNumberRangeCodec.parse('5000~')).toEqual({ min: 5000, max: null });
  expect(urlNumberRangeCodec.parse('~2000')).toEqual({ min: null, max: 2000 });
  expect(urlNumberRangeCodec.parse('5000~1000')).toBeUndefined();
  expect(urlNumberRangeCodec.parse('abc~100')).toBeUndefined();
  expect(urlNumberRangeCodec.serialize?.({ min: 5000, max: null })).toBe('5000~');
  expect(urlNumberRangeCodec.serialize?.({ min: null, max: null })).toBe('');
});
