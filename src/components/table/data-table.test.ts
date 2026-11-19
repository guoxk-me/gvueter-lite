import { afterEach, expect, test, vi } from 'vite-plus/test';
import { flushPromises, mount } from '@vue/test-utils';
import { type Component, shallowRef } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createQueryRuntime, queryRuntimeKey } from '@/query/runtime';
import { ApiError } from '@/http/api-error';
import DataTable from './DataTable.vue';
import type { TableCommandOutcome, TableRequest } from './types';
interface Row {
  id: string;
  name: string;
}
type Request = TableRequest<{ keyword: string }, { team: string }>;
interface Handle {
  refresh: () => Promise<TableCommandOutcome>;
  submitSearch: () => Promise<TableCommandOutcome>;
  selectedIds: readonly string[];
}
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});
function fixture(
  read = vi.fn(async (_request: Request) => ({ records: [{ id: '1', name: 'first' }], total: 40 })),
  extra: Record<string, unknown> = {},
  slots = {},
) {
  const notify = vi.fn();
  const identity = shallowRef({ accountId: 'a', context: 'a1' });
  const runtime = createQueryRuntime({ identity, notify });
  const wrapper = mount(DataTable as Component, {
    props: {
      tableId: 'test',
      queryContext: { team: 'a' },
      selectable: true,
      searchDefaults: { keyword: '' },
      searchFields: [{ name: 'keyword', label: '搜索', control: 'input' }],
      columns: [{ id: 'name', title: '姓名', field: 'name', sortField: 'name' }],
      query: (request: Request) => ({
        queryKey: ['a1', 'rows', request],
        queryFn: () => read(request),
      }),
      ...extra,
    },
    slots,
    global: {
      provide: { [queryRuntimeKey as symbol]: runtime },
      plugins: [[VueQueryPlugin, { queryClient: runtime.client }]],
    },
  });
  cleanups.push(() => {
    wrapper.unmount();
    runtime.dispose();
  });
  return { wrapper, read, notify, handle: wrapper.vm as unknown as Handle };
}
async function settled() {
  await flushPromises();
  await flushPromises();
}
test('drafts stay out of paging and refresh; applying search issues one final query', async () => {
  const { wrapper, read, handle } = fixture();
  await settled();
  await wrapper.get('input').setValue('draft');
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '下一页')!
    .trigger('click');
  await settled();
  expect(read.mock.lastCall![0]).toMatchObject({ search: { keyword: '' }, page: 2 });
  await handle.refresh();
  expect(read.mock.lastCall![0].search.keyword).toBe('');
  const count = read.mock.calls.length;
  expect(await handle.submitSearch()).toEqual({ status: 'success' });
  await settled();
  expect(read).toHaveBeenCalledTimes(count + 1);
  expect(read.mock.lastCall![0]).toMatchObject({ search: { keyword: 'draft' }, page: 1 });
});
test('equivalent context retains page; changed context resets once and disabled queries hide cached rows', async () => {
  const { wrapper, read } = fixture();
  await settled();
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '下一页')!
    .trigger('click');
  await settled();
  const count = read.mock.calls.length;
  await wrapper.setProps({ queryContext: { team: 'a' } });
  await settled();
  expect(read).toHaveBeenCalledTimes(count);
  await wrapper.setProps({ queryContext: { team: 'b' } });
  await settled();
  expect(read).toHaveBeenCalledTimes(count + 1);
  expect(read.mock.lastCall![0].page).toBe(1);
  await wrapper.setProps({ queryEnabled: false });
  await settled();
  expect(wrapper.text()).not.toContain('first');
  await wrapper.get('input').setValue('unsubmitted');
  await wrapper.setProps({ queryEnabled: true });
  await settled();
  expect(read.mock.lastCall![0].search.keyword).toBe('');
});
test('refresh failure keeps legal selection and successful refresh intersects current page IDs', async () => {
  const { wrapper, read, handle } = fixture();
  await settled();
  await wrapper.get('[aria-label="选择 1"]').trigger('click');
  expect(handle.selectedIds).toEqual(['1']);
  read.mockRejectedValueOnce(new ApiError({ message: 'rejected', kind: 'http', status: 400 }));
  expect(await handle.refresh()).toEqual({ status: 'failed' });
  expect(handle.selectedIds).toEqual(['1']);
  expect(wrapper.text()).toContain('first');
  // AI modified: failed refreshes retain known pagination and explicitly identify stale results.
  const pagination = wrapper.get('[data-slot="table-pagination"]');
  expect(pagination.text()).toContain('共 40 条');
  expect(pagination.text()).toContain('刷新失败，显示上次结果');
  expect(pagination.text()).not.toContain('分页信息暂不可用');
  read.mockResolvedValueOnce({ records: [{ id: '2', name: 'second' }], total: 1 });
  await handle.refresh();
  await settled();
  expect(handle.selectedIds).toEqual([]);
  expect(pagination.text()).not.toContain('刷新失败');
});
test('failed initial reads hide unknown totals and successful empty reads restore zero pagination', async () => {
  const read = vi.fn(async (_request: Request) => ({ records: [] as Row[], total: 0 }));
  read.mockRejectedValueOnce(new ApiError({ message: 'rejected', kind: 'http', status: 400 }));
  const { wrapper, handle } = fixture(read);
  await settled();
  const pagination = wrapper.get('[data-slot="table-pagination"]');
  expect(pagination.text()).toContain('分页信息暂不可用');
  expect(pagination.text()).not.toContain('共 0 条');
  for (const button of pagination.findAll('button'))
    expect(button.attributes('disabled')).toBeDefined();
  expect(pagination.get('[role="combobox"]').attributes('disabled')).toBeDefined();
  expect(await handle.refresh()).toEqual({ status: 'success' });
  await settled();
  expect(pagination.text()).toContain('共 0 条');
  expect(pagination.text()).toContain('第 1 / 1 页');
  expect(pagination.text()).not.toContain('分页信息暂不可用');
});
test('new uncached query hides old rows; missing row IDs are explicit contract errors', async () => {
  let finish!: (page: { records: Row[]; total: number }) => void;
  const { wrapper, read, notify } = fixture();
  await settled();
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '下一页')!
    .trigger('click');
  await settled();
  expect(wrapper.text()).not.toContain('first');
  expect(wrapper.text()).toContain('正在加载');
  finish({ records: [{ id: '', name: 'invalid' }], total: 1 });
  await settled();
  expect(wrapper.text()).toContain('表格行键缺失或非法');
  expect(notify).toHaveBeenCalledWith('表格行键缺失或非法');
});
test('an empty cell slot remains authoritative over a render callback', async () => {
  const render = vi.fn(() => 'fallback');
  const { wrapper } = fixture(
    undefined,
    { columns: [{ id: 'name', title: '姓名', render }] },
    { 'cell-name': () => [] },
  );
  await settled();
  expect(render).not.toHaveBeenCalled();
  expect(wrapper.text()).not.toContain('fallback');
});

// AI modified: identical successful query data still needs to reveal an explicitly resubmitted tree search.
test('resubmitting the same tree search reveals matches while refresh preserves manual collapse', async () => {
  interface TreeRow extends Row {
    children?: TreeRow[];
  }
  const records: TreeRow[] = [
    { id: 'root', name: 'Root', children: [{ id: 'child', name: 'Child' }] },
  ];
  const { wrapper, handle } = fixture(
    vi.fn(async (_request: Request) => ({ records, total: 1 })),
    {
      paginated: false,
      getChildren: (row: TreeRow) => row.children,
    },
  );
  await settled();
  await wrapper.get('input').setValue('child');
  await handle.submitSearch();
  await settled();
  expect(wrapper.findAll('tbody tr[data-row-id]')).toHaveLength(2);
  await wrapper.get('button[aria-label="收起 root"]').trigger('click');
  await handle.refresh();
  await settled();
  expect(wrapper.findAll('tbody tr[data-row-id]')).toHaveLength(1);
  await handle.submitSearch();
  await settled();
  expect(wrapper.findAll('tbody tr[data-row-id]')).toHaveLength(2);
});

// AI modified: branch hints must follow legal selection after records disappear or become unselectable.
test('refresh removes invalid hidden selections and their branch hints', async () => {
  interface TreeRow extends Row {
    isActive: boolean;
    children?: TreeRow[];
  }
  let records: TreeRow[] = [
    {
      id: 'root',
      name: 'Root',
      isActive: true,
      children: [
        { id: 'child', name: 'Child', isActive: true },
        { id: 'sibling', name: 'Sibling', isActive: true },
      ],
    },
  ];
  const { wrapper, handle } = fixture(
    vi.fn(async (_request: Request) => ({ records, total: 1 })),
    {
      paginated: false,
      getChildren: (row: TreeRow) => row.children,
      isRowSelectable: (row: TreeRow) => row.isActive,
    },
  );
  await settled();
  await wrapper.get('[aria-label="展开 root"]').trigger('click');
  await wrapper.get('[aria-label="选择 child"]').trigger('click');
  await wrapper.get('[aria-label="选择 sibling"]').trigger('click');
  await wrapper.get('[aria-label="收起 root"]').trigger('click');
  expect(wrapper.get('[data-slot="hidden-selection"]').text()).toBe('含 2 个已选');
  records = [
    {
      id: 'root',
      name: 'Root',
      isActive: true,
      children: [{ id: 'child', name: 'Child', isActive: false }],
    },
  ];
  await handle.refresh();
  await settled();
  expect(handle.selectedIds).toEqual([]);
  expect(wrapper.find('[data-slot="hidden-selection"]').exists()).toBe(false);
});

// AI modified: summary removals use submitted search, retain drafts and reset pagination.
test('removing a submitted condition retains unrelated drafts, sort and correct dirty state', async () => {
  const read = vi.fn(async (_request: Request) => ({
    records: [{ id: '1', name: 'first' }],
    total: 40,
  }));
  const { wrapper, handle } = fixture(read, {
    searchSummary: true,
    searchDefaults: { keyword: '', owner: '' },
    searchFields: [
      { name: 'keyword', label: '关键词', control: 'input' },
      { name: 'owner', label: '负责人', control: 'input' },
    ],
  });
  await settled();
  await wrapper.findAll('input')[0]!.setValue('applied');
  await wrapper.findAll('input')[1]!.setValue('林安');
  await handle.submitSearch();
  await settled();
  await wrapper.get('th[data-column="name"] button').trigger('click');
  await settled();
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '下一页')!
    .trigger('click');
  await settled();
  await wrapper.findAll('input')[0]!.setValue('draft');
  const count = read.mock.calls.length;
  await wrapper.get('[aria-label="移除 负责人：林安"]').trigger('click');
  await settled();
  expect(read).toHaveBeenCalledTimes(count + 1);
  expect(read.mock.lastCall![0]).toMatchObject({
    search: { keyword: 'applied', owner: '' },
    page: 1,
    sort: { field: 'name', direction: 'asc' },
  });
  expect(wrapper.findAll('input')[0]!.element.value).toBe('draft');
  expect(wrapper.findAll('input')[1]!.element.value).toBe('');
  expect(wrapper.get('[data-slot="table-search-summary"]').text()).toContain('关键词：applied');
  expect(wrapper.get('[data-slot="table-filter-status"]').text()).toContain('条件已修改');
  await wrapper.findAll('input')[0]!.setValue('applied');
  expect(wrapper.get('[data-slot="table-filter-status"]').text()).not.toContain('条件已修改');
  await wrapper.get('[aria-label="移除 关键词：applied"]').trigger('click');
  await settled();
  expect(read.mock.lastCall![0].search).toEqual({ keyword: '', owner: '' });
  expect(wrapper.find('[data-slot="table-search-summary"]').exists()).toBe(false);
});
