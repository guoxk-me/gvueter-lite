import { z } from 'zod';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { flushPromises, mount } from '@vue/test-utils';
import { type Component, shallowRef } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createQueryRuntime, queryRuntimeKey } from '@/query/runtime';
import { ApiError } from '@/http/api-error';
import DataTable from './DataTable.vue';
import TableCellText from './TableCellText.vue';
import TableRowActions from './TableRowActions.vue';
import { TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'vue-sonner';
import type { TableCommandOutcome, TableRequest } from './types';
interface Row {
  id: string;
  name: string;
}
type Request = TableRequest<{ keyword: string }, { team: string }>;
interface Handle {
  getRequest: () => Request;
  goToPage: (page: number) => Promise<TableCommandOutcome>;
  refresh: () => Promise<TableCommandOutcome>;
  submitSearch: () => Promise<TableCommandOutcome>;
  selectedIds: readonly string[];
}
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.documentElement.classList.remove('table-fullscreen-open');
  document.body.style.overflow = '';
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
  const skeleton = wrapper.get('tbody[aria-hidden="true"] tr[data-slot="table-skeleton-row"]');
  expect(skeleton.findAll('td')).toHaveLength(wrapper.findAll('thead th').length);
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
  expect(wrapper.text()).not.toContain('条件已修改');
  await wrapper.findAll('input')[0]!.setValue('applied');
  expect(read).toHaveBeenCalledTimes(count + 1);
  await wrapper.get('[aria-label="移除 关键词：applied"]').trigger('click');
  await settled();
  expect(read.mock.lastCall![0].search).toEqual({ keyword: '', owner: '' });
  expect(wrapper.find('[data-slot="table-search-summary"]').exists()).toBe(false);
});

test('a successful refresh of a removed last page returns to the last valid page', async () => {
  const { wrapper, handle, read } = fixture();
  await settled();
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '下一页')!
    .trigger('click');
  await settled();
  read.mockResolvedValueOnce({ records: [], total: 18 });
  read.mockResolvedValueOnce({ records: [{ id: 'remaining', name: '保留项目' }], total: 18 });
  await handle.refresh();
  await settled();
  expect(read.mock.calls.map(([request]) => request.page)).toEqual([1, 2, 2, 1]);
  expect(wrapper.get('[data-slot="table-pagination"]').text()).toContain('第 1 / 1 页');
  expect(wrapper.text()).toContain('保留项目');
});

test('TableRowActions filters visibility, renders all actions inline and confirms destructive writes', async () => {
  const onView = vi.fn();
  const onDelete = vi.fn(async () => undefined);
  const wrapper = mount(TableRowActions, {
    attachTo: document.body,
    props: {
      rowLabel: 'ORD-1',
      actions: [
        { id: 'view', label: '查看', onClick: onView },
        { id: 'hidden', label: '无权限', visible: false, onClick: vi.fn() },
        {
          id: 'delete',
          label: '删除',
          variant: 'destructive',
          confirm: { title: '确认删除订单？', description: '删除后不可恢复' },
          onClick: onDelete,
        },
      ],
    },
  });
  cleanups.push(() => wrapper.unmount());
  await wrapper.get('button[aria-label="查看 ORD-1"]').trigger('click');
  expect(onView).toHaveBeenCalledTimes(1);
  expect(wrapper.text()).not.toContain('无权限');
  expect(wrapper.find('button[aria-label="ORD-1更多操作"]').exists()).toBe(false);
  await wrapper.get('button[aria-label="删除 ORD-1"]').trigger('click');
  await settled();
  const confirmBtn = Array.from(document.body.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === '确认删除',
  )!;
  confirmBtn.click();
  await settled();
  expect(onDelete).toHaveBeenCalledTimes(1);
});

test.each(['取消', '确认删除'])(
  'TableRowActions keeps the closing confirmation intact after %s',
  async (dismiss) => {
    const onDelete = vi.fn();
    const wrapper = mount(TableRowActions, {
      props: {
        actions: [
          { id: 'delete', label: '删除', confirm: { title: '删除当前记录？' }, onClick: onDelete },
        ],
      },
      global: {
        // Retain the content as a browser would during the CSS exit animation.
        stubs: {
          AlertDialog: {
            props: ['open'],
            template: '<section :data-open="open"><slot /></section>',
          },
          AlertDialogContent: { template: '<div><slot /></div>' },
          AlertDialogHeader: { template: '<header><slot /></header>' },
          AlertDialogTitle: { template: '<h2><slot /></h2>' },
          AlertDialogDescription: { template: '<p><slot /></p>' },
          AlertDialogFooter: { template: '<footer><slot /></footer>' },
        },
      },
    });
    cleanups.push(() => wrapper.unmount());
    await wrapper.get('button[aria-label="删除"]').trigger('click');
    await wrapper
      .findAll('footer button')
      .find((b) => b.text() === dismiss)!
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('section').attributes('data-open')).toBe('false');
    expect(wrapper.get('h2').text()).toBe('删除当前记录？');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(onDelete).toHaveBeenCalledTimes(dismiss === '取消' ? 0 : 1);
  },
);

test('TableCellText wraps truncated text with Tooltip without native title and disables tooltip when expanded', async () => {
  const scrollWidthSpy = vi
    .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.textContent && this.textContent.length > 20 ? 400 : 80;
    });
  const clientWidthSpy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120);
  cleanups.push(() => {
    scrollWidthSpy.mockRestore();
    clientWidthSpy.mockRestore();
  });

  const longText = '超长备注内容用于验证表格单元格省略后展示完整 Tooltip 浮层提示';
  const wrapper = mount(
    {
      components: { TooltipProvider, TableCellText },
      template:
        '<TooltipProvider :delay-duration="0"><TableCellText :text="text" title="备注" :has-explicit-width="true" /></TooltipProvider>',
      data: () => ({ text: longText }),
    },
    { attachTo: document.body },
  );
  cleanups.push(() => wrapper.unmount());
  await settled();

  const toggle = wrapper.get('[data-slot="table-text-toggle"]');
  expect(toggle.attributes('title')).toBeUndefined();
  expect(toggle.attributes('aria-expanded')).toBe('false');

  await toggle.trigger('focus');
  await settled();
  const tooltip = document.body.querySelector('[data-table-cell-tooltip]');
  expect(tooltip).not.toBeNull();
  expect(tooltip?.querySelector('[role="tooltip"]')?.textContent?.trim()).toBe(longText);

  await toggle.trigger('click');
  await settled();
  expect(toggle.attributes('aria-expanded')).toBe('true');
  expect(document.body.querySelector('[data-table-cell-tooltip]')).toBeNull();
});

test('DataTable formats select option labels and string arrays in search summary chips', async () => {
  const read = vi.fn(async () => ({ records: [{ id: '1', name: 'Alpha' }], total: 1 }));
  const { wrapper } = fixture(read, {
    searchSummary: true,
    searchDefaults: { keyword: '', status: '', tags: [] as string[] },
    searchFields: [
      { name: 'keyword', label: '关键词', control: 'input' },
      {
        name: 'status',
        label: '状态',
        control: 'select',
        props: {
          options: [
            { label: '进行中', value: 'active' },
            { label: '已归档', value: 'archived' },
          ],
        },
      },
      {
        name: 'tags',
        label: '标签',
        control: 'select',
        props: {
          options: [
            { label: '重点', value: 'vip' },
            { label: '加急', value: 'urgent' },
          ],
          multiple: true,
        },
      },
    ],
    urlSync: {
      ready: shallowRef(true),
      initialState: { search: { status: 'active', tags: ['vip', 'urgent'] } },
      externalVersion: shallowRef(0),
      externalState: shallowRef(null),
      syncedSearchKeys: ['status', 'tags'],
      write: vi.fn(),
    },
  });
  await settled();
  const summary = wrapper.get('[data-slot="table-search-summary"]');
  expect(summary.text()).toContain('状态：进行中');
  expect(summary.text()).toContain('标签：重点、加急');
  await summary.get('button[aria-label="移除 标签：重点、加急"]').trigger('click');
  await settled();
  expect(summary.text()).toContain('状态：进行中');
  expect(summary.text()).not.toContain('标签：');
});

test('TableRowActions re-checks availability before confirm and catches non-confirm async failures', async () => {
  const toastError = vi.spyOn(toast, 'error').mockImplementation(() => '');
  const onDelete = vi.fn(async () => {});
  const onSync = vi.fn(async () => {
    throw new Error('网络异常');
  });
  const wrapper = mount(TableRowActions, {
    props: {
      rowLabel: '订单 A',
      actions: [
        { id: 'sync', label: '同步', onClick: onSync },
        {
          id: 'delete',
          label: '删除',
          variant: 'destructive',
          confirm: { title: '确认删除' },
          onClick: onDelete,
        },
      ],
    },
    attachTo: document.body,
  });
  cleanups.push(() => {
    toastError.mockRestore();
    wrapper.unmount();
  });

  // Non-confirm async failure reports via toast instead of unhandled rejection
  await wrapper
    .findAll('button')
    .find((b) => b.text() === '同步')!
    .trigger('click');
  await settled();
  expect(toastError).toHaveBeenCalledWith('网络异常');

  // Confirm dialog blocks stale execution if background refresh disables the action
  await wrapper
    .findAll('button')
    .find((b) => b.text() === '删除')!
    .trigger('click');
  await settled();
  await wrapper.setProps({
    actions: [
      { id: 'sync', label: '同步', onClick: onSync },
      {
        id: 'delete',
        label: '删除',
        variant: 'destructive',
        disabled: true,
        confirm: { title: '确认删除' },
        onClick: onDelete,
      },
    ],
  });
  await settled();
  const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('确认删除'),
  )!;
  expect(confirmBtn.disabled).toBe(true);
  expect(document.body.textContent).toContain('该操作当前不可用');
  expect(onDelete).not.toHaveBeenCalled();
});

test('collapsed filter validation expands to reveal errors, alertdialog blocks fullscreen Esc, and multi-instance lock stays intact', async () => {
  localStorage.clear();
  const tableA = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A' }], total: 1 })),
    {
      tableId: 'collapsed-validate',
      defaultSearchCollapsed: true,
      collapsedVisibleCount: 1,
      searchDefaults: { keyword: '', name: '' },
      searchFields: [
        { name: 'keyword', label: '关键词', control: 'input' },
        { name: 'name', label: '名称', control: 'input', rule: z.string().min(1, '请输入名称') },
      ],
    },
  );
  const tableB = fixture(
    vi.fn(async () => ({ records: [{ id: '2', name: 'B' }], total: 1 })),
    { tableId: 'sibling-table' },
  );
  document.body.appendChild(tableA.wrapper.element);
  await settled();

  await tableA.wrapper.get('form').trigger('submit');
  await settled();
  expect(tableA.wrapper.get('.table-search').classes()).not.toContain('table-search-collapsed');
  expect(tableA.wrapper.text()).toContain('请输入名称');

  // Fullscreen scroll lock survives unmounting an unrelated non-fullscreen table B
  const vmA = tableA.wrapper.vm as unknown as { toggleFullscreen: () => void };
  vmA.toggleFullscreen();
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(true);
  tableB.wrapper.unmount();
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(true);

  // AlertDialog open inside fullscreen prevents Escape from closing fullscreen
  const alertDialog = document.createElement('div');
  alertDialog.setAttribute('role', 'alertdialog');
  document.body.appendChild(alertDialog);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(true);
  alertDialog.remove();

  vmA.toggleFullscreen();
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(false);
});

test('sticky tables retain the header surface and apply variants to the scroll viewport', async () => {
  const { wrapper } = fixture(undefined, {
    fillHeight: true,
    striped: true,
    bordered: true,
    showIndex: true,
  });
  await settled();
  const header = wrapper.get('thead');
  expect(header.classes()).toEqual(expect.arrayContaining(['sticky', '[&_th]:bg-muted']));
  expect(header.classes()).not.toContain('bg-card');
  expect(header.text()).toContain('序号');
  const viewport = wrapper.get('[data-slot="table-scroll-viewport"]');
  expect(viewport.classes()).not.toContain('border');
  expect(viewport.attributes()).toMatchObject({
    'data-striped': 'true',
    'data-bordered': 'true',
    'data-density': 'default',
  });
  expect(wrapper.get('table').classes()).not.toContain('table-fixed');
});

test('sortable headers announce the active direction and the next action', async () => {
  const { wrapper } = fixture();
  await settled();
  const header = wrapper.get('th[data-column="name"]');
  for (const [direction, nextAction] of [
    ['none', '点击升序'],
    ['ascending', '点击降序'],
    ['descending', '取消排序'],
  ] as const) {
    expect(header.attributes('aria-sort')).toBe(direction);
    const button = header.get('button');
    expect(button.attributes('aria-label')).toContain(nextAction);
    await button.trigger('click');
    await settled();
  }
  expect(header.attributes('aria-sort')).toBe('none');
});

// AI modified: a consumer must not mutate the live query or submit drafts when navigating.
test('request snapshots isolate applied filters and support bounded page navigation', async () => {
  const { wrapper, handle, read } = fixture();
  await settled();
  await wrapper.get('input').setValue('pending');
  const snapshot = handle.getRequest();
  expect(snapshot.search.keyword).toBe('');
  snapshot.search.keyword = 'mutated';
  expect(await handle.goToPage(999)).toEqual({ status: 'not-executed' });
  expect(handle.getRequest().page).toBe(1);
  expect(await handle.goToPage(2)).toEqual({ status: 'success' });
  expect(read.mock.lastCall![0]).toMatchObject({ search: { keyword: '' }, page: 2 });
  expect(wrapper.get<HTMLInputElement>('input').element.value).toBe('pending');
});

// AI modified: command completion follows the destination read even if it loses a race.
test('page navigation awaits a slow read and reports failed and superseded requests', async () => {
  const { handle, read } = fixture();
  await settled();
  let finish!: () => void;
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ records: [{ id: '2', name: 'next' }], total: 40 });
      }),
  );
  const done = vi.fn();
  const slow = handle.goToPage(2).then(done);
  await settled();
  expect(done).not.toHaveBeenCalled();
  finish();
  await slow;
  expect(done).toHaveBeenCalledWith({ status: 'success' });
  const older = handle.goToPage(1);
  const newer = handle.refresh();
  expect(await older).toEqual({ status: 'superseded' });
  expect(await newer).toEqual({ status: 'success' });
  const fresh = fixture();
  await settled();
  fresh.read.mockRejectedValueOnce(new ApiError({ kind: 'http', status: 400, message: 'failed' }));
  expect(await fresh.handle.goToPage(2)).toEqual({ status: 'failed' });
});

// AI modified: re-opening a confirmation must not silently retry a lost response.
test('an unknown batch stays blocked until reviewed and unlocking never submits', async () => {
  const execute = vi
    .fn()
    .mockRejectedValueOnce(new ApiError({ kind: 'unknown', message: 'lost' }))
    .mockResolvedValue(undefined);
  const verify = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const { wrapper } = fixture(undefined, {
    batchActions: [{ id: 'archive', label: '归档', execute, verify }],
  });
  await settled();
  await wrapper.get('[aria-label="选择 1"]').trigger('click');
  async function choose() {
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '归档')!
      .trigger('click');
    await settled();
  }
  const button = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((node) =>
      node.textContent?.includes(label),
    )!;
  await choose();
  button('确认归档').click();
  await settled();
  expect(button('确认归档').disabled).toBe(true);
  button('取消').click();
  await settled();
  await choose();
  expect(button('确认归档').disabled).toBe(true);
  expect(verify).toHaveBeenCalledTimes(1);
  expect(verify).toHaveBeenCalledWith(['1']);
  button('重新核实结果').click();
  await settled();
  expect(verify).toHaveBeenCalledTimes(2);
  expect(execute).toHaveBeenCalledTimes(1);
  await choose();
  button('确认归档').click();
  await settled();
  expect(execute).toHaveBeenCalledTimes(2);
});

// AI modified: recovery must not prevent unrelated records from being processed.
test('a lost response blocks only the affected batch rows', async () => {
  const execute = vi
    .fn()
    .mockRejectedValueOnce(new ApiError({ kind: 'timeout', message: 'timeout' }))
    .mockResolvedValue(undefined);
  const { wrapper } = fixture(
    vi.fn(async () => ({
      records: [
        { id: '1', name: 'first' },
        { id: '2', name: 'second' },
      ],
      total: 2,
    })),
    { batchActions: [{ id: 'archive', label: '归档', execute }] },
  );
  const toggle = (id: string) => wrapper.get('[aria-label="选择 ' + id + '"]').trigger('click');
  const click = async (text: string) => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (node) => node.textContent?.trim() === text,
    );
    if (button) button.click();
    else
      await wrapper
        .findAll('button')
        .find((node) => node.text() === text)!
        .trigger('click');
    await settled();
  };
  await settled();
  await toggle('1');
  await click('归档');
  await click('确认归档');
  await click('取消');
  await toggle('1');
  await toggle('2');
  await click('归档');
  expect(document.body.textContent).not.toContain('操作结果未确认');
  await click('确认归档');
  expect(execute.mock.calls).toEqual([[['1']], [['2']]]);
});

test('a partial batch retains failed rows and retries only those IDs', async () => {
  const execute = vi
    .fn()
    .mockResolvedValueOnce({ failures: [{ id: '2', message: '记录被引用' }] })
    .mockResolvedValueOnce(undefined);
  const { wrapper, handle } = fixture(
    vi.fn(async () => ({
      records: [
        { id: '1', name: 'a' },
        { id: '2', name: 'b' },
      ],
      total: 2,
    })),
    { batchActions: [{ id: 'remove', label: '移除', execute }] },
  );
  await settled();
  for (const id of ['1', '2']) await wrapper.get('[aria-label="选择 ' + id + '"]').trigger('click');
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '移除')!
    .trigger('click');
  await settled();
  function confirm(label: string) {
    const button = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (el) => el.textContent?.includes(label),
    );
    expect(button).toBeDefined();
    button!.click();
  }
  confirm('确认移除');
  await settled();
  expect(execute).toHaveBeenCalledWith(['1', '2']);
  expect(handle.selectedIds).toEqual(['2']);
  expect(document.body.textContent).toContain('记录被引用');
  expect(document.body.textContent).toContain('成功 1 条，失败 1 条');
  confirm('重试失败项');
  await settled();
  expect(execute).toHaveBeenLastCalledWith(['2']);
  expect(handle.selectedIds).toEqual([]);
});

test('inline actions reserve the label and lock the row until the pending action settles', async () => {
  let finish!: () => void;
  const task = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const run = vi.fn(() => task);
  const wrapper = mount(TableRowActions, {
    props: {
      actions: [
        { id: 'run', label: '处理', onClick: run },
        { id: 'second', label: '另一个', onClick: run },
      ],
    },
  });
  cleanups.push(() => wrapper.unmount());
  const [first, second] = wrapper.findAll('button');
  await first!.trigger('click');
  expect(first!.attributes('aria-busy')).toBe('true');
  expect(first!.text()).toBe('处理');
  expect(second!.attributes('disabled')).toBeDefined();
  await second!.trigger('click');
  expect(run).toHaveBeenCalledTimes(1);
  finish();
  await settled();
  expect(first!.attributes('aria-busy')).toBe('false');
});

test('image and status cells keep the display size and support error fallback', async () => {
  const { wrapper } = fixture(undefined, {
    columns: [
      { id: 'avatar', title: '头像', type: 'image', read: () => '/avatar.png' },
      { id: 'status', title: '状态', type: 'status', read: () => '已启用' },
    ],
  });
  await settled();
  const host = wrapper.get('[data-slot="image-thumbnail"]');
  expect(host.attributes('style')).toContain('40px');
  expect(host.get('img').attributes('loading')).toBe('lazy');
  expect(wrapper.get('[data-slot="badge"]').text()).toBe('已启用');
  await host.get('img').trigger('error');
  expect(host.find('img').exists()).toBe(false);
  expect(host.get('[role="img"]').attributes('aria-label')).toBe('图片加载失败');
});

test('batch confirmation rejects stale eligibility and unexpected result IDs', async () => {
  const eligible = shallowRef(true);
  const execute = vi.fn(async () => ({
    failures: [{ id: 'foreign', message: 'outside selection' }],
  }));
  const { wrapper, handle } = fixture(undefined, {
    batchActions: [{ id: 'archive', label: '归档', eligible: () => eligible.value, execute }],
  });
  await settled();
  await wrapper.get('[aria-label="选择 1"]').trigger('click');
  await wrapper
    .findAll('button')
    .find((button) => button.text() === '归档')!
    .trigger('click');
  await settled();
  const confirm = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (button) => button.textContent?.includes('确认归档'),
  )!;
  eligible.value = false;
  await settled();
  expect(confirm.disabled).toBe(true);
  confirm.click();
  expect(execute).not.toHaveBeenCalled();
  eligible.value = true;
  await settled();
  confirm.click();
  await settled();
  expect(execute).toHaveBeenCalledWith(['1']);
  expect(document.body.textContent).toContain('返回的记录与提交内容不符');
  expect(confirm.disabled).toBe(true);
  expect(handle.selectedIds).toEqual(['1']);
});
