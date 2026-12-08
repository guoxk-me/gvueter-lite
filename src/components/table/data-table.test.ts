import { afterEach, expect, test, vi } from 'vite-plus/test';
import { flushPromises, mount } from '@vue/test-utils';
import { type Component, shallowRef } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createQueryRuntime, queryRuntimeKey } from '@/query/runtime';
import { ApiError } from '@/http/api-error';
import DataTable from './DataTable.vue';
import TableCellText from './TableCellText.vue';
import TableColumnSettings from './TableColumnSettings.vue';
import TableRowActions from './TableRowActions.vue';
import { TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'vue-sonner';
import { estimateColumnMinWidth } from './use-column-layout';
import { reorderIds } from './use-drag-reorder';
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

test('direct header drag reorder, edge resize, quick pin, density and row drag reorder work cohesively', async () => {
  localStorage.clear();
  interface MultiRow extends Row {
    owner: string;
    role: string;
  }
  const records: MultiRow[] = [
    { id: 'r1', name: 'Alpha', owner: 'Lin', role: 'Admin' },
    { id: 'r2', name: 'Beta', owner: 'Chen', role: 'Editor' },
  ];
  const { wrapper } = fixture(
    vi.fn(async () => ({ records, total: 2 })),
    {
      tableId: 'drag-test',
      rowDraggable: true,
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 120 },
        { id: 'role', title: '角色', field: 'role', width: 120 },
      ],
    },
  );
  await settled();

  // 1. Direct header column drag reorder (move 'role' before 'owner')
  const roleTh = wrapper.get('th[data-column="role"]');
  const ownerTh = wrapper.get('th[data-column="owner"]');
  await roleTh.trigger('dragstart');
  await ownerTh.trigger('dragover');
  await ownerTh.trigger('drop');
  await roleTh.trigger('dragend');
  expect(
    wrapper.findAll('thead th[data-column]').map((th) => th.attributes('data-column')),
  ).toEqual(['name', 'role', 'owner']);

  // 2. Direct header column quick pin
  await wrapper.get('th[data-column="role"] [data-slot="column-pin-trigger"]').trigger('click');
  expect(wrapper.get('th[data-column="role"]').attributes('data-fixed')).toBe('left');

  // 3. Direct row drag reorder (move r2 before r1)
  const rows = wrapper.findAll('tbody tr[data-row-id]');
  expect(rows.map((tr) => tr.attributes('data-row-id'))).toEqual(['r1', 'r2']);
  await rows[1]!.trigger('dragstart');
  await rows[0]!.trigger('dragover');
  await rows[0]!.trigger('drop');
  await rows[1]!.trigger('dragend');
  expect(
    wrapper.findAll('tbody tr[data-row-id]').map((tr) => tr.attributes('data-row-id')),
  ).toEqual(['r2', 'r1']);

  // 4. Double-click column resizer resets width and resetLayout restores default order
  const vm = wrapper.vm as unknown as {
    setDensity: (d: 'compact' | 'default' | 'comfortable') => void;
    resetLayout: () => void;
  };
  vm.setDensity('compact');
  await settled();
  expect(wrapper.get('[data-slot="table-container"]').attributes('data-density')).toBe('compact');
  vm.resetLayout();
  await settled();
  expect(wrapper.get('[data-slot="table-container"]').attributes('data-density')).toBe('default');
  expect(
    wrapper.findAll('thead th[data-column]').map((th) => th.attributes('data-column')),
  ).toEqual(['name', 'owner', 'role']);
  expect(
    wrapper.findAll('tbody tr[data-row-id]').map((tr) => tr.attributes('data-row-id')),
  ).toEqual(['r1', 'r2']);
});

test('plain tables can move the first column while tree hierarchy and explicit locks stay in place', async () => {
  localStorage.clear();
  const plain = fixture(
    vi.fn(async () => ({ records: [{ id: 'p1', name: 'A' }], total: 1 })),
    {
      tableId: 'first-column-plain',
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'name', width: 120 },
        { id: 'audit', title: '审计', field: 'name', width: 120, lockPosition: true },
      ],
    },
  );
  await settled();
  const nameTh = plain.wrapper.get('th[data-column="name"]');
  expect(nameTh.attributes('draggable')).toBe('true');
  expect(nameTh.find('[data-slot="column-lock-indicator"]').exists()).toBe(false);
  await nameTh.trigger('dragstart');
  await plain.wrapper.get('th[data-column="owner"]').trigger('dragover');
  await plain.wrapper.get('th[data-column="owner"]').trigger('drop');
  expect(
    plain.wrapper.findAll('thead th[data-column]').map((th) => th.attributes('data-column')),
  ).toEqual(['owner', 'name', 'audit']);
  const auditTh = plain.wrapper.get('th[data-column="audit"]');
  expect(auditTh.attributes('draggable')).toBeUndefined();
  expect(auditTh.get('[data-slot="column-lock-indicator"]').attributes('title')).toBe(
    '该列位置固定',
  );

  const tree = fixture(
    vi.fn(async () => ({ records: [{ id: 't1', name: 'Root' }], total: 1 })),
    {
      tableId: 'first-column-tree',
      paginated: false,
      getChildren: () => undefined,
      columns: [
        { id: 'name', title: '名称', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'name', width: 120 },
        { id: 'role', title: '角色', field: 'name', width: 120 },
      ],
    },
  );
  await settled();
  const hierarchyTh = tree.wrapper.get('th[data-column="name"]');
  expect(hierarchyTh.attributes('draggable')).toBeUndefined();
  expect(hierarchyTh.get('[data-slot="column-lock-indicator"]').attributes('title')).toBe(
    '层级列位置固定',
  );
  expect(tree.wrapper.get('th[data-column="owner"]').attributes('draggable')).toBe('true');
});

test('search collapse, fullscreen toggle, summary footer, copyable cells and emptyText work together', async () => {
  localStorage.clear();
  interface OrderRow extends Row {
    amount: number;
    remark: string;
  }
  const records: OrderRow[] = [
    { id: 'ORD-1', name: 'Alpha', amount: 120, remark: '' },
    { id: 'ORD-2', name: 'Beta', amount: 80, remark: '加急' },
  ];
  const { wrapper } = fixture(
    vi.fn(async () => ({ records, total: 2 })),
    {
      tableId: 'benchmark-features',
      emptyText: '—',
      searchDefaults: { f1: '', f2: '', f3: '', f4: '', f5: '' },
      searchFields: [
        { name: 'f1', label: '字段1', control: 'input' },
        { name: 'f2', label: '字段2', control: 'input' },
        { name: 'f3', label: '字段3', control: 'input' },
        { name: 'f4', label: '字段4', control: 'input' },
        { name: 'f5', label: '字段5', control: 'input' },
      ],
      columns: [
        { id: 'id', title: '编号', field: 'id', width: 120, copyable: true },
        {
          id: 'amount',
          title: '金额',
          field: 'amount',
          width: 100,
          align: 'right',
          summary: (rows: readonly OrderRow[]) => rows.reduce((s, r) => s + r.amount, 0),
        },
        { id: 'remark', title: '备注', field: 'remark', width: 140 },
      ],
    },
  );
  await settled();

  // 1. Summary footer row (paginated defaults to page total)
  const summary = wrapper.get('[data-slot="table-summary"]');
  expect(summary.get('[data-summary-column="id"]').text()).toBe('本页合计');
  expect(summary.get('[data-summary-column="amount"]').text()).toBe('200');

  // 2. Empty value fallback & copyable cell trigger
  expect(wrapper.get('tbody tr[data-row-id="ORD-1"] td[data-column="remark"]').text()).toBe('—');
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  const copyTrigger = wrapper.get(
    'tbody tr[data-row-id="ORD-1"] td[data-column="id"] [data-slot="cell-copy-trigger"]',
  );
  await copyTrigger.trigger('click');
  await settled();
  expect(writeText).toHaveBeenCalledWith('ORD-1');
  expect(copyTrigger.attributes('aria-label')).toBe('已复制 编号');

  // 3. Collapsible search bar & unified View settings dialog (search toggle + fullscreen)
  const collapseBtn = wrapper.findAll('button').find((b) => b.text().includes('收起'))!;
  await collapseBtn.trigger('click');
  expect(wrapper.get('.table-search').classes()).toContain('table-search-collapsed');
  await wrapper.get('button[aria-label="视图"]').trigger('click');
  await settled();
  const viewDialog = document.body.querySelector('[role="dialog"]')!;
  const searchSwitch = viewDialog.querySelector<HTMLButtonElement>(
    'button[aria-label="显示筛选栏"]',
  )!;
  searchSwitch.click();
  await settled();
  expect(wrapper.get('.table-search').attributes('style')).toContain('display: none');
  searchSwitch.click();
  await settled();

  // 4. Fullscreen toggle from View dialog & exit from toolbar shortcut
  viewDialog.querySelector<HTMLButtonElement>('button[aria-label="全屏查看"]')!.click();
  await settled();
  expect(wrapper.get('section').attributes('data-fullscreen')).toBe('true');
  await wrapper.get('button[aria-label="退出全屏"]').trigger('click');
  expect(wrapper.get('section').attributes('data-fullscreen')).toBeUndefined();
});

test('leading system columns combine sticky offsets with left-fixed business columns', async () => {
  localStorage.clear();
  const { wrapper } = fixture(
    vi.fn(async () => ({
      records: [
        { id: 'r1', name: 'Alpha' },
        { id: 'r2', name: 'Beta' },
      ],
      total: 40,
    })),
    {
      tableId: 'sticky-offset-test',
      selectable: true,
      showIndex: true,
      pageSize: 10,
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 180, fixed: 'left' },
        { id: 'extra', title: '说明', field: 'name', width: 240 },
      ],
    },
  );
  await settled();
  // Select (48px) + Index (52px) => business left-fixed column starts at 100px
  expect(wrapper.get('th[data-system-column="select"]').attributes('style')).toContain('left: 0px');
  expect(wrapper.get('th[data-system-column="index"]').attributes('style')).toContain('left: 48px');
  expect(wrapper.get('th[data-column="name"]').attributes('style')).toContain('left: 100px');
  expect(wrapper.get('tbody tr[data-row-id="r1"] td[data-system-column="index"]').text()).toBe('1');
  expect(wrapper.get('tbody tr[data-row-id="r2"] td[data-system-column="index"]').text()).toBe('2');
  // Explicit-width column removes the 256px max-w-64 truncation cap
  const cellTextContainer = wrapper.get('tbody tr[data-row-id="r1"] td[data-column="name"] span');
  expect(cellTextContainer.classes()).toContain('w-full');
  expect(cellTextContainer.classes()).not.toContain('max-w-64');
  // Default rowDraggable is false so normal cell text remains selectable
  expect(wrapper.find('[data-slot="row-drag-handle"]').exists()).toBe(false);
});

test('column settings exposes explicit left/right pin buttons and supports search + select all', async () => {
  const columns = [
    {
      id: 'c1',
      title: '编号',
      group: '',
      fixed: undefined as 'left' | 'right' | undefined,
      minWidth: 88,
      canPin: true,
      canPinLeft: true,
      canPinRight: false,
      isVisible: true,
      isRequired: true,
      peers: ['c1', 'c2'],
    },
    {
      id: 'c2',
      title: '客户',
      group: '',
      fixed: 'left' as const,
      minWidth: 96,
      canPin: true,
      canPinLeft: true,
      canPinRight: true,
      isVisible: true,
      isRequired: false,
      peers: ['c1', 'c2'],
    },
    {
      id: 'c3',
      title: '状态',
      group: '',
      fixed: 'right' as const,
      minWidth: 88,
      canPin: true,
      canPinLeft: true,
      canPinRight: true,
      isVisible: true,
      isRequired: false,
      peers: ['c3'],
    },
    {
      id: 'c4',
      title: '地区',
      group: '',
      fixed: undefined,
      minWidth: 88,
      canPin: true,
      canPinLeft: true,
      canPinRight: true,
      isVisible: false,
      isRequired: false,
      peers: ['c4'],
    },
    {
      id: 'c5',
      title: '渠道',
      group: '',
      fixed: undefined,
      minWidth: 88,
      canPin: true,
      canPinLeft: true,
      canPinRight: true,
      isVisible: true,
      isRequired: false,
      peers: ['c5'],
    },
    {
      id: 'c6',
      title: '金额',
      group: '',
      fixed: undefined,
      minWidth: 112,
      canPin: true,
      canPinLeft: true,
      canPinRight: true,
      isVisible: true,
      isRequired: false,
      peers: ['c6'],
    },
    {
      id: 'c7',
      title: '备注',
      group: '',
      fixed: undefined,
      minWidth: 88,
      canPin: true,
      canPinLeft: true,
      canPinRight: true,
      isVisible: true,
      isRequired: false,
      peers: ['c7'],
    },
  ];
  const wrapper = mount(TableColumnSettings, {
    attachTo: document.body,
    props: { columns, hasOverrides: true, density: 'default' },
  });
  cleanups.push(() => wrapper.unmount());
  await wrapper.get('button[aria-label="视图"]').trigger('click');
  await settled();
  const dialog = document.body.querySelector('[role="dialog"]')!;
  // c1 has canPinLeft=true, canPinRight=false (like tree hierarchy column)
  expect(dialog.querySelector('button[aria-label="将编号固定到左侧"]')).not.toBeNull();
  expect(dialog.querySelector('button[aria-label="将编号固定到右侧"]')).toBeNull();
  // c2 is pinned left -> left button is pressed and unpins on click; right button switches to right
  expect(
    dialog.querySelector('button[aria-label="取消左侧固定客户"]')?.getAttribute('aria-pressed'),
  ).toBe('true');
  dialog.querySelector<HTMLButtonElement>('button[aria-label="取消左侧固定客户"]')?.click();
  expect(wrapper.emitted('fixed')?.[0]).toEqual(['c2', 'none']);
  // c3 is pinned right -> right button is pressed and unpins on click
  expect(
    dialog.querySelector('button[aria-label="取消右侧固定状态"]')?.getAttribute('aria-pressed'),
  ).toBe('true');
  const searchInput = dialog.querySelector<HTMLInputElement>('input[aria-label="搜索列名"]')!;
  searchInput.value = '备注';
  searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  await settled();
  expect(dialog.querySelectorAll('ul[aria-label="表格列"] li').length).toBe(1);
});

test('tree hierarchy column forbids right-pinning, pinned hidden columns stay visible on unpin, and only edge pinned columns cast shadows', async () => {
  localStorage.clear();
  interface TreeRow extends Row {
    code: string;
    owner: string;
    children?: TreeRow[];
  }
  const tree = fixture(
    vi.fn(async () => ({
      records: [{ id: 't1', name: '技术中心', code: 'tech', owner: '林安' }] as TreeRow[],
      total: 1,
    })),
    {
      tableId: 'pin-guard-tree',
      paginated: false,
      getChildren: (row: TreeRow) => row.children,
      columns: [
        { id: 'name', title: '部门名称', field: 'name', width: 200 },
        { id: 'code', title: '部门编号', field: 'code', width: 140 },
        { id: 'owner', title: '负责人', field: 'owner', width: 120, lockPosition: true },
      ],
    },
  );
  await settled();
  // Tree hierarchy column can pin left via header trigger, then unpin cleanly (never jumps to right!)
  await tree.wrapper
    .get('th[data-column="name"] [data-slot="column-pin-trigger"]')
    .trigger('click');
  expect(tree.wrapper.get('th[data-column="name"]').attributes('data-fixed')).toBe('left');
  expect(tree.wrapper.get('th[data-column="name"]').attributes('data-fixed-edge')).toBe('left');
  await tree.wrapper
    .get('th[data-column="name"] [data-slot="column-pin-trigger"]')
    .trigger('click');
  expect(tree.wrapper.get('th[data-column="name"]').attributes('data-fixed')).toBeUndefined();
  // lockPosition column exposes no header pin trigger
  expect(
    tree.wrapper.find('th[data-column="owner"] [data-slot="column-pin-trigger"]').exists(),
  ).toBe(false);
  // Multi-pin edge shadow & hidden->pinned->unpinned stays visible
  const plain = fixture(
    vi.fn(async () => ({
      records: [{ id: 'p1', name: 'Alpha', code: 'A1', owner: 'Lin' }] as TreeRow[],
      total: 1,
    })),
    {
      tableId: 'pin-edge-and-hidden',
      columns: [
        { id: 'name', title: '名称', field: 'name', width: 160, fixed: 'left' },
        { id: 'code', title: '编号', field: 'code', width: 120, fixed: 'left' },
        { id: 'owner', title: '负责人', field: 'owner', width: 120 },
      ],
    },
  );
  await settled();
  // Only the innermost left-fixed column ('code') carries data-fixed-edge="left"
  expect(plain.wrapper.get('th[data-column="name"]').attributes('data-fixed-edge')).toBeUndefined();
  expect(plain.wrapper.get('th[data-column="code"]').attributes('data-fixed-edge')).toBe('left');
  // Hide 'owner', then pin it left, then unpin it -> 'owner' must remain visible
  await plain.wrapper.get('button[aria-label="视图"]').trigger('click');
  await settled();
  const dialog = document.body.querySelector('[role="dialog"]')!;
  dialog.querySelector<HTMLButtonElement>('button[aria-label="显示负责人"]')?.click();
  await settled();
  expect(plain.wrapper.find('th[data-column="owner"]').exists()).toBe(false);
  dialog.querySelector<HTMLButtonElement>('button[aria-label="将负责人固定到左侧"]')?.click();
  await settled();
  expect(plain.wrapper.find('th[data-column="owner"]').exists()).toBe(true);
  dialog.querySelector<HTMLButtonElement>('button[aria-label="取消左侧固定负责人"]')?.click();
  await settled();
  expect(plain.wrapper.find('th[data-column="owner"]').exists()).toBe(true);
  // Header right-pin trigger directly pins right and toggles off cleanly
  await plain.wrapper
    .get('th[data-column="owner"] [data-slot="column-pin-right-trigger"]')
    .trigger('click');
  expect(plain.wrapper.get('th[data-column="owner"]').attributes('data-fixed')).toBe('right');
  await plain.wrapper
    .get('th[data-column="owner"] [data-slot="column-pin-right-trigger"]')
    .trigger('click');
  expect(plain.wrapper.get('th[data-column="owner"]').attributes('data-fixed')).toBeUndefined();
});

test('column minimum widths adapt dynamically to title length, sort icon, tooltip and explicit minWidth', async () => {
  const shortMin = estimateColumnMinWidth(
    { id: 's', title: '状态', field: 'name' },
    { pinButtonCount: 2 },
  );
  const sortableMin = estimateColumnMinWidth(
    { id: 'a', title: '状态', field: 'name', sortField: 'name' },
    { pinButtonCount: 2 },
  );
  const longTooltipMin = estimateColumnMinWidth(
    { id: 'g', title: '距目标差额（万元）', field: 'name', tooltip: '说明' },
    { pinButtonCount: 2 },
  );
  const explicitMin = estimateColumnMinWidth(
    { id: 'x', title: '操作', minWidth: 140 },
    { pinButtonCount: 2 },
  );
  expect(sortableMin).toBeGreaterThan(shortMin);
  expect(longTooltipMin).toBeGreaterThan(sortableMin);
  expect(explicitMin).toBe(140);

  localStorage.clear();
  const { wrapper } = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A' }], total: 1 })),
    {
      tableId: 'dynamic-min-width',
      columns: [
        { id: 'short', title: '状态', field: 'name', width: 120 },
        {
          id: 'long',
          title: '距目标差额（万元）',
          field: 'name',
          sortField: 'name',
          tooltip: '口径说明',
          width: 240,
        },
      ],
    },
  );
  await settled();
  await wrapper.get('button[aria-label="视图"]').trigger('click');
  await settled();
  const dialog = document.body.querySelector('[role="dialog"]')!;
  const shortInput = dialog.querySelector<HTMLInputElement>('input[aria-label="状态列宽"]')!;
  const longInput = dialog.querySelector<HTMLInputElement>(
    'input[aria-label="距目标差额（万元）列宽"]',
  )!;
  expect(Number(longInput.min)).toBeGreaterThan(Number(shortInput.min));
  expect(Number(longInput.min)).toBeGreaterThanOrEqual(200);
});

test('selection bar, row click/current highlight, tooltip, striped/bordered, pagination ellipsis and empty slot work', async () => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    media: '(min-width: 640px)',
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  const execute = vi.fn(async () => undefined);
  const { wrapper } = fixture(
    vi.fn(async (req: Request) => ({
      records: [
        { id: `p${req.page}-1`, name: `Row ${req.page}-1` },
        { id: `p${req.page}-2`, name: `Row ${req.page}-2` },
      ],
      total: 200,
    })),
    {
      tableId: 'p1-features',
      selectable: true,
      striped: true,
      bordered: true,
      highlightCurrentRow: true,
      pageSize: 10,
      batchActions: [{ id: 'archive', label: '归档', variant: 'destructive', execute }],
      columns: [
        {
          id: 'name',
          title: '姓名',
          field: 'name',
          tooltip: '显示完整名称',
          width: 180,
        },
      ],
    },
  );
  await settled();
  // Striped, bordered, column tooltip
  const container = wrapper.get('[data-slot="table-container"]');
  expect(container.attributes('data-striped')).toBe('true');
  expect(container.attributes('data-bordered')).toBe('true');
  expect(wrapper.get('[data-slot="column-tooltip-trigger"]').attributes('aria-label')).toContain(
    '显示完整名称',
  );
  // Pagination ellipsis appears when total pages = 20
  expect(wrapper.findAll('[data-slot="pagination-ellipsis"]').length).toBe(1);
  // Row click sets current highlight and emits rowClick
  await wrapper.get('tbody tr[data-row-id="p1-1"]').trigger('click');
  expect(wrapper.get('tbody tr[data-row-id="p1-1"]').attributes('data-current')).toBe('true');
  expect(wrapper.emitted('rowClick')?.[0]?.[0]).toEqual({ id: 'p1-1', name: 'Row 1-1' });
  // Selection bar appears on check and opens 1-step confirm dialog
  await wrapper.get('tbody tr[data-row-id="p1-1"] [role="checkbox"]').trigger('click');
  await settled();
  const selectionBar = wrapper.get('[data-slot="table-selection-bar"]');
  expect(selectionBar.text()).toContain('已选择 1 项');
  await selectionBar
    .findAll('button')
    .find((b) => b.text() === '归档')!
    .trigger('click');
  await settled();
  const confirmBtn = Array.from(document.body.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === '确认归档',
  )!;
  confirmBtn.click();
  await settled();
  expect(execute).toHaveBeenCalledWith(['p1-1']);
  vi.unstubAllGlobals();

  // Empty slot renders custom empty state when unfiltered
  const emptyFixture = fixture(
    vi.fn(async () => ({ records: [], total: 0 })),
    { tableId: 'empty-slot-test' },
    {
      empty: ({ hasAppliedSearch }: { hasAppliedSearch: boolean }) =>
        hasAppliedSearch ? '筛选为空' : '首次无数据，点击新建',
    },
  );
  await settled();
  expect(emptyFixture.wrapper.get('[data-slot="table-state"]').text()).toContain(
    '首次无数据，点击新建',
  );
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

test('DataTable aligns collapse threshold for 4 fields, marks dirty drafts, formats localized summaries and clears all', async () => {
  const read = vi.fn(async () => ({ records: [{ id: '1', name: 'Alpha' }], total: 1 }));
  const { wrapper } = fixture(read, {
    searchSummary: true,
    defaultSearchCollapsed: true,
    searchDefaults: {
      keyword: '',
      owner: '',
      period: '',
      amountRange: { min: null as number | null, max: null as number | null },
    },
    searchFields: [
      { name: 'keyword', label: '关键词', control: 'input' },
      { name: 'owner', label: '负责人', control: 'input' },
      { name: 'period', label: '日期区间', control: 'date-range' },
      {
        name: 'amountRange',
        label: '金额',
        control: 'number-range',
        props: { prefix: '¥' },
      },
    ],
  });
  await settled();

  // Exactly 4 fields with default collapsed must expose an Expand button for the 4th field.
  expect(wrapper.get('.table-search').classes()).toContain('table-search-collapsed');
  const fields = wrapper.findAll('.table-search [data-slot="field"]');
  expect(fields[2]!.attributes('data-collapsed-field')).toBeUndefined();
  expect(fields[3]!.attributes('data-collapsed-field')).toBe('true');

  const expandBtn = wrapper.findAll('button').find((button) => button.text().includes('展开'))!;
  expect(expandBtn.attributes('aria-expanded')).toBe('false');
  await expandBtn.trigger('click');
  expect(wrapper.get('.table-search').classes()).not.toContain('table-search-collapsed');

  // Editing draft marks the Query button dirty without applying immediately.
  const submitBtn = wrapper.get('button[type="submit"]');
  expect(submitBtn.attributes('data-dirty')).toBeUndefined();
  await wrapper.get('input[id$="-keyword"]').setValue('订单');
  await wrapper.get('input[data-range-bound="min"]').setValue('5000');
  expect(submitBtn.attributes('data-dirty')).toBe('true');
  expect(wrapper.find('[data-slot="search-dirty-indicator"]').exists()).toBe(true);

  // Re-collapsing while a hidden field has an unsubmitted draft shows draft hint on Expand button.
  const collapseBtn = wrapper.findAll('button').find((button) => button.text().includes('收起'))!;
  await collapseBtn.trigger('click');
  expect(wrapper.findAll('button').some((button) => button.text().includes('展开（含待查）'))).toBe(
    true,
  );

  // Submitting clears dirty indicator, shows hidden applied count on Expand, and exposes Clear all for >= 2 chips.
  await wrapper.get('form').trigger('submit');
  await settled();
  expect(submitBtn.attributes('data-dirty')).toBeUndefined();
  expect(wrapper.findAll('button').some((button) => button.text().includes('展开 (1)'))).toBe(true);
  const summary = wrapper.get('[data-slot="table-search-summary"]');
  expect(summary.findAll('[data-slot="table-search-chip"]')).toHaveLength(2);
  expect(summary.text()).toContain('关键词：订单');
  expect(summary.text()).toContain('金额：≥ ¥5,000');

  const clearAllBtn = summary.get('[data-slot="table-search-clear-all"]');
  await clearAllBtn.trigger('click');
  await settled();
  expect(wrapper.find('[data-slot="table-search-summary"]').exists()).toBe(false);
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

test('copyable cells report failure without showing copied state when clipboard rejects', async () => {
  const toastError = vi.spyOn(toast, 'error').mockImplementation(() => '');
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
    configurable: true,
  });
  const { wrapper } = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'Alpha' }], total: 1 })),
    {
      tableId: 'copy-fail',
      columns: [{ id: 'name', title: '姓名', field: 'name', copyable: true }],
    },
  );
  cleanups.push(() => toastError.mockRestore());
  await settled();

  const trigger = wrapper.get('[data-slot="cell-copy-trigger"]');
  await trigger.trigger('click');
  await settled();
  expect(trigger.classes()).not.toContain('is-copied');
  expect(trigger.attributes('aria-label')).toBe('复制 姓名');
  expect(toastError).toHaveBeenCalledWith('复制姓名失败，请手动复制');
});

test('reorderIds and drag drop respect before/after side accurately', async () => {
  expect(reorderIds(['a', 'b', 'c'], 'a', 'b', 'before')).toBeNull();
  expect(reorderIds(['a', 'b', 'c'], 'a', 'b', 'after')).toEqual(['b', 'a', 'c']);
  expect(reorderIds(['a', 'b', 'c'], 'c', 'b', 'before')).toEqual(['a', 'c', 'b']);
  expect(reorderIds(['a', 'b', 'c'], 'c', 'b', 'after')).toBeNull();

  localStorage.clear();
  const { wrapper } = fixture(
    vi.fn(async () => ({
      records: [
        { id: 'r1', name: 'Alpha' },
        { id: 'r2', name: 'Beta' },
        { id: 'r3', name: 'Gamma' },
      ],
      total: 3,
    })),
    {
      tableId: 'drag-side',
      rowDraggable: true,
      columns: [
        { id: 'a', title: 'A', field: 'name', width: 120 },
        { id: 'b', title: 'B', field: 'name', width: 120 },
        { id: 'c', title: 'C', field: 'name', width: 120 },
      ],
    },
  );
  await settled();

  const colA = wrapper.get('th[data-column="a"]');
  const colB = wrapper.get('th[data-column="b"]');
  vi.spyOn(colB.element, 'getBoundingClientRect').mockReturnValue({
    left: 100,
    width: 100,
    top: 0,
    height: 40,
    right: 200,
    bottom: 40,
    x: 100,
    y: 0,
    toJSON: () => {},
  });
  // Dragging A onto the left half ('before') of B keeps ['a', 'b', 'c'] unchanged
  await colA.trigger('dragstart');
  await colB.trigger('dragover', { clientX: 110 });
  expect(colB.attributes('data-column-drop')).toBe('before');
  await colB.trigger('drop');
  expect(
    wrapper.findAll('thead th[data-column]').map((th) => th.attributes('data-column')),
  ).toEqual(['a', 'b', 'c']);

  // Dragging A onto the right half ('after') of B moves A after B
  await colA.trigger('dragstart');
  await colB.trigger('dragover', { clientX: 190 });
  expect(colB.attributes('data-column-drop')).toBe('after');
  await colB.trigger('drop');
  expect(
    wrapper.findAll('thead th[data-column]').map((th) => th.attributes('data-column')),
  ).toEqual(['b', 'a', 'c']);
});

test('tree hierarchy controls stay on hierarchy column after pinning another column, and header pin controls are accessible buttons', async () => {
  localStorage.clear();
  interface TreeNode extends Row {
    code: string;
    children?: TreeNode[];
  }
  const treeRecords: TreeNode[] = [
    {
      id: 'd1',
      name: '研发中心',
      code: 'DEV',
      children: [{ id: 'd2', name: '前端组', code: 'FE' }],
    },
  ];
  const { wrapper } = fixture(
    vi.fn(async () => ({ records: treeRecords, total: 1 })),
    {
      tableId: 'tree-pin-hierarchy',
      paginated: false,
      getChildren: (row: TreeNode) => row.children,
      columns: [
        { id: 'name', title: '部门名称', field: 'name', width: 200 },
        { id: 'code', title: '部门编号', field: 'code', width: 140 },
      ],
    },
  );
  await settled();

  const pinCodeBtn = wrapper.get('th[data-column="code"] [data-slot="column-pin-trigger"]');
  expect(pinCodeBtn.element.tagName).toBe('BUTTON');
  expect(pinCodeBtn.attributes('aria-pressed')).toBe('false');
  expect(pinCodeBtn.element.closest('[aria-hidden="true"]')).toBeNull();

  await pinCodeBtn.trigger('click');
  await settled();
  expect(pinCodeBtn.attributes('aria-pressed')).toBe('true');

  // After pinning 'code' left, 'code' moves first visually, but tree expand button stays in 'name'
  expect(
    wrapper.findAll('thead th[data-column]').map((th) => th.attributes('data-column')),
  ).toEqual(['code', 'name']);
  const codeCell = wrapper.get('tbody tr[data-row-id="d1"] td[data-column="code"]');
  const nameCell = wrapper.get('tbody tr[data-row-id="d1"] td[data-column="name"]');
  expect(codeCell.find('button[aria-expanded]').exists()).toBe(false);
  expect(nameCell.find('button[aria-expanded]').exists()).toBe(true);
});

test('detail rows preserve zebra striping, block stale context menus, and label/fullscreen props work', async () => {
  localStorage.clear();
  const { wrapper } = fixture(
    vi.fn(async () => ({
      records: [
        { id: 'r1', name: 'Row 1' },
        { id: 'r2', name: 'Row 2' },
        { id: 'r3', name: 'Row 3' },
      ],
      total: 3,
    })),
    {
      tableId: 'detail-a11y',
      label: '订单列表',
      striped: true,
      columns: [{ id: 'name', title: '姓名', field: 'name' }],
    },
    {
      'row-detail': ({ row }: { row: Row }) => `明细 ${row.name}`,
      'row-context-menu': ({ row }: { row: Row }) => `菜单 ${row.name}`,
    },
  );
  await settled();

  // Accessible label overrides technical tableId
  expect(wrapper.get('section').attributes('aria-label')).toBe('订单列表');
  expect(wrapper.get('table').attributes('aria-label')).toBe('订单列表');

  // Expand row 1 detail: data-even on data rows remains r1(no), r2(yes), r3(no)
  await wrapper.get('tbody tr[data-row-id="r1"] [data-slot="detail-toggle"]').trigger('click');
  await settled();
  expect(wrapper.get('tbody tr[data-row-id="r1"]').attributes('data-even')).toBeUndefined();
  expect(wrapper.get('tbody tr[data-row-id="r2"]').attributes('data-even')).toBe('true');
  expect(wrapper.get('tbody tr[data-row-id="r3"]').attributes('data-even')).toBeUndefined();

  // Detail row stops contextmenu propagation so stale row targets cannot be reused
  const detailRow = wrapper.get('[data-slot="table-detail-row"]');
  const bodyCtx = vi.fn();
  wrapper.get('tbody').element.addEventListener('contextmenu', bodyCtx);
  await detailRow.trigger('contextmenu');
  expect(bodyCtx).not.toHaveBeenCalled();

  // Fullscreen locks scroll via html class without clobbering body inline overflow, and restores focus on exit
  document.body.style.overflow = 'hidden';
  const vm = wrapper.vm as unknown as { toggleFullscreen: () => void };
  vm.toggleFullscreen();
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(true);
  expect(wrapper.get('section').attributes('role')).toBe('dialog');
  expect(wrapper.get('section').attributes('aria-modal')).toBe('true');
  // Simulate Settings dialog finishing close and clearing its own inline body overflow
  document.body.style.overflow = '';
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(true);
  // Escape does not exit fullscreen while a popover wrapper is open
  const popper = document.createElement('div');
  popper.setAttribute('data-reka-popper-content-wrapper', '');
  document.body.appendChild(popper);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(true);
  popper.remove();

  vm.toggleFullscreen();
  await settled();
  expect(document.documentElement.classList.contains('table-fullscreen-open')).toBe(false);
  expect(document.body.style.overflow).toBe('');
  expect(wrapper.get('section').attributes('role')).toBeUndefined();
});

test('keyboard column pin restores focus, wide resize starts from rendered width, and CSV export respects row drag order', async () => {
  localStorage.clear();
  const { wrapper } = fixture(
    vi.fn(async () => ({
      records: [
        { id: 'r1', name: 'Alpha', owner: 'Lin' },
        { id: 'r2', name: 'Beta', owner: 'Chen' },
      ],
      total: 2,
    })),
    {
      tableId: 'pin-resize-csv',
      rowDraggable: true,
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 160 },
      ],
    },
  );
  document.body.appendChild(wrapper.element);
  await settled();

  // 1. Keyboard pin restores focus to the same column's left pin button
  const pinBtn = wrapper.get('th[data-column="owner"] [data-slot="column-pin-trigger"]');
  (pinBtn.element as HTMLElement).focus();
  await pinBtn.trigger('click');
  await settled();
  const active = document.activeElement as HTMLElement | null;
  expect(active?.closest('th')?.getAttribute('data-column')).toBe('owner');
  expect(active?.getAttribute('data-pin-side')).toBe('left');

  // 2. Wide-screen resize starts from rendered cell width (e.g. 200px) rather than configured 160px
  const nameTh = wrapper.get('th[data-column="name"]');
  vi.spyOn(nameTh.element, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    width: 200,
    top: 0,
    height: 40,
    right: 200,
    bottom: 40,
    x: 0,
    y: 0,
    toJSON: () => {},
  });
  const resizer = nameTh.get('[data-slot="column-resizer"]');
  await resizer.trigger('pointerdown', { clientX: 200 });
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 212 }));
  window.dispatchEvent(new PointerEvent('pointerup', { clientX: 212 }));
  await settled();
  expect((nameTh.element as HTMLElement).style.width).toBe('212px');

  // 3. Reordering rows updates the records passed to TableExport
  const rows = wrapper.findAll('tbody tr[data-row-id]');
  await rows[1]!.trigger('dragstart');
  await rows[0]!.trigger('dragover');
  await rows[0]!.trigger('drop');
  await rows[1]!.trigger('dragend');
  await settled();
  const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
  const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  let exportedText = '';
  const origBlob = globalThis.Blob;
  vi.spyOn(globalThis, 'Blob').mockImplementation(function (
    this: Blob,
    parts?: BlobPart[],
    options?: BlobPropertyBag,
  ) {
    exportedText = (parts ?? []).map(String).join('');
    return new origBlob(parts, options);
  } as unknown as typeof Blob);
  cleanups.push(() => {
    createUrl.mockRestore();
    revokeUrl.mockRestore();
    vi.restoreAllMocks();
  });
  await wrapper.get('button[aria-label="导出 CSV / Excel"]').trigger('click');
  await settled();
  const currentPageBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('当前页'),
  )!;
  currentPageBtn.click();
  await settled();
  expect(exportedText.indexOf('Beta')).toBeLessThan(exportedText.indexOf('Alpha'));
});

test('collapsed filter validation expands to reveal errors, alertdialog blocks fullscreen Esc, and multi-instance lock stays intact', async () => {
  localStorage.clear();
  const tableA = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A' }], total: 1 })),
    {
      tableId: 'collapsed-validate',
      defaultSearchCollapsed: true,
      collapsedVisibleCount: 1,
      searchDefaults: { keyword: '', amountRange: { min: null, max: null } },
      searchFields: [
        { name: 'keyword', label: '关键词', control: 'input' },
        { name: 'amountRange', label: '金额区间', control: 'number-range' },
      ],
    },
  );
  const tableB = fixture(
    vi.fn(async () => ({ records: [{ id: '2', name: 'B' }], total: 1 })),
    { tableId: 'sibling-table' },
  );
  document.body.appendChild(tableA.wrapper.element);
  await settled();

  // Expand, enter invalid number range (min > max), collapse again, then submit
  await tableA.wrapper.get('[data-slot="table-search-collapse-toggle"]').trigger('click');
  await tableA.wrapper.get('input[data-range-bound="min"]').setValue('8000');
  await tableA.wrapper.get('input[data-range-bound="max"]').setValue('3000');
  await tableA.wrapper.get('[data-slot="table-search-collapse-toggle"]').trigger('click');
  expect(tableA.wrapper.get('.table-search').classes()).toContain('table-search-collapsed');

  await tableA.wrapper.get('form').trigger('submit');
  await settled();
  expect(tableA.wrapper.get('.table-search').classes()).not.toContain('table-search-collapsed');
  expect(tableA.wrapper.text()).toContain('最小值不能大于最大值');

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

test('first column drag preserves sibling rendered widths, row reorder works via keyboard/popover, and legacy layout migrates once', async () => {
  localStorage.clear();
  localStorage.setItem(
    'gvueter-lite:table-layout:v1:Projects',
    JSON.stringify({ hidden: ['owner'], order: [], widths: {}, pinned: {}, density: 'compact' }),
  );
  const { wrapper } = fixture(
    vi.fn(async () => ({
      records: [
        { id: 'r1', name: 'Alpha', owner: 'Lin' },
        { id: 'r2', name: 'Beta', owner: 'Chen' },
      ],
      total: 2,
    })),
    {
      tableId: 'basic-table-migrated',
      legacyTableIds: ['项目列表', 'Projects'],
      label: '项目列表',
      rowDraggable: true,
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 120 },
      ],
    },
  );
  document.body.appendChild(wrapper.element);
  await settled();

  // 1. Legacy English layout migrates to stable key even in Chinese UI, and legacy key is deleted
  expect(wrapper.get('[data-slot="table-container"]').attributes('data-density')).toBe('compact');
  expect(wrapper.find('th[data-column="owner"]').exists()).toBe(false);
  expect(localStorage.getItem('gvueter-lite:table-layout:v1:basic-table-migrated')).not.toBeNull();
  expect(localStorage.getItem('gvueter-lite:table-layout:v1:Projects')).toBeNull();

  // Reset layout clears new key and never re-migrates on subsequent mount
  (wrapper.vm as unknown as { resetLayout: () => void }).resetLayout();
  await settled();
  expect(localStorage.getItem('gvueter-lite:table-layout:v1:basic-table-migrated')).toBeNull();
  expect(localStorage.getItem('gvueter-lite:table-layout:v1:Projects')).toBeNull();
  expect(wrapper.find('th[data-column="owner"]').exists()).toBe(true);

  // 2. First drag snapshots sibling rendered width (e.g. name=240, owner=180) so table does not shrink
  const nameTh = wrapper.get('th[data-column="name"]');
  const ownerTh = wrapper.get('th[data-column="owner"]');
  vi.spyOn(nameTh.element, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    width: 240,
    top: 0,
    height: 40,
    right: 240,
    bottom: 40,
    x: 0,
    y: 0,
    toJSON: () => {},
  });
  vi.spyOn(ownerTh.element, 'getBoundingClientRect').mockReturnValue({
    left: 240,
    width: 180,
    top: 0,
    height: 40,
    right: 420,
    bottom: 40,
    x: 240,
    y: 0,
    toJSON: () => {},
  });
  const resizer = ownerTh.get('[data-slot="column-resizer"]');
  await resizer.trigger('pointerdown', { clientX: 420 });
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 432 }));
  window.dispatchEvent(new PointerEvent('pointerup', { clientX: 432 }));
  await settled();
  expect((nameTh.element as HTMLElement).style.width).toBe('240px');
  expect((ownerTh.element as HTMLElement).style.width).toBe('192px');

  // 3. Keyboard ArrowUp on row handle reorders rows without mouse drag
  const secondHandle = wrapper.get('tbody tr[data-row-id="r2"] [data-slot="row-drag-handle"]');
  expect(secondHandle.element.tagName).toBe('BUTTON');
  (secondHandle.element as HTMLElement).focus();
  await secondHandle.trigger('keydown.up');
  await settled();
  expect(
    wrapper.findAll('tbody tr[data-row-id]').map((tr) => tr.attributes('data-row-id')),
  ).toEqual(['r2', 'r1']);
});

test('wide-screen single/two-column drags preserve >640px widths, migration prioritizes active locale, skips corrupt JSON, and retains legacy keys on QuotaExceededError', async () => {
  // 1. Both zh-CN and en-US legacy keys present -> active locale label wins
  localStorage.clear();
  localStorage.setItem(
    'gvueter-lite:table-layout:v1:项目列表',
    JSON.stringify({ hidden: [], order: [], widths: {}, pinned: {}, density: 'compact' }),
  );
  localStorage.setItem(
    'gvueter-lite:table-layout:v1:Projects',
    JSON.stringify({ hidden: [], order: [], widths: {}, pinned: {}, density: 'comfortable' }),
  );
  const enFirst = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A', owner: 'Lin' }], total: 1 })),
    {
      tableId: 'locale-priority-table',
      legacyTableIds: ['项目列表', 'Projects'],
      label: 'Projects',
      columns: [
        { id: 'name', title: 'Name', field: 'name', width: 160 },
        { id: 'owner', title: 'Owner', field: 'owner', width: 160 },
      ],
    },
  );
  await settled();
  expect(enFirst.wrapper.get('[data-slot="table-container"]').attributes('data-density')).toBe(
    'comfortable',
  );

  // 2. Corrupted JSON in first legacy key falls through to second valid legacy key
  localStorage.clear();
  localStorage.setItem('gvueter-lite:table-layout:v1:项目列表', '{invalid-json');
  localStorage.setItem(
    'gvueter-lite:table-layout:v1:Projects',
    JSON.stringify({ hidden: ['owner'], order: [], widths: {}, pinned: {}, density: 'compact' }),
  );
  const corruptFallback = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A', owner: 'Lin' }], total: 1 })),
    {
      tableId: 'corrupt-fallback-table',
      legacyTableIds: ['项目列表', 'Projects'],
      label: '项目列表',
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 160 },
      ],
    },
  );
  await settled();
  expect(
    corruptFallback.wrapper.get('[data-slot="table-container"]').attributes('data-density'),
  ).toBe('compact');
  expect(corruptFallback.wrapper.find('th[data-column="owner"]').exists()).toBe(false);

  // 3. QuotaExceededError on setItem preserves legacy key instead of deleting it
  localStorage.clear();
  localStorage.setItem(
    'gvueter-lite:table-layout:v1:项目列表',
    JSON.stringify({ hidden: ['owner'], order: [], widths: {}, pinned: {}, density: 'compact' }),
  );
  const setItemSpy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('QuotaExceededError');
  });
  cleanups.push(() => setItemSpy.mockRestore());
  fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A', owner: 'Lin' }], total: 1 })),
    {
      tableId: 'quota-table',
      legacyTableIds: ['项目列表', 'Projects'],
      label: '项目列表',
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 160 },
      ],
    },
  );
  await settled();
  setItemSpy.mockRestore();
  expect(localStorage.getItem('gvueter-lite:table-layout:v1:项目列表')).not.toBeNull();
  expect(localStorage.getItem('gvueter-lite:table-layout:v1:quota-table')).toBeNull();

  // 4. Wide-screen >640px columns (e.g. 2 columns at 860px each) do not clamp to 640px on drag
  localStorage.clear();
  const wide = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A', owner: 'Lin' }], total: 1 })),
    {
      tableId: 'wide-two-col',
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 160 },
      ],
    },
  );
  await settled();
  const nameTh = wide.wrapper.get('th[data-column="name"]');
  const ownerTh = wide.wrapper.get('th[data-column="owner"]');
  vi.spyOn(nameTh.element, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    width: 860,
    top: 0,
    height: 40,
    right: 860,
    bottom: 40,
    x: 0,
    y: 0,
    toJSON: () => {},
  });
  vi.spyOn(ownerTh.element, 'getBoundingClientRect').mockReturnValue({
    left: 860,
    width: 860,
    top: 0,
    height: 40,
    right: 1720,
    bottom: 40,
    x: 860,
    y: 0,
    toJSON: () => {},
  });
  await nameTh.get('[data-slot="column-resizer"]').trigger('pointerdown', { clientX: 860 });
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 872 }));
  window.dispatchEvent(new PointerEvent('pointerup', { clientX: 872 }));
  await settled();
  expect((nameTh.element as HTMLElement).style.width).toBe('872px');
  expect((ownerTh.element as HTMLElement).style.width).toBe('860px');

  // 5. 4K fullscreen single-column drag (>2400px, e.g. 3716px + 12px -> 3728px) persists and restores cleanly
  localStorage.clear();
  const fourK = fixture(
    vi.fn(async () => ({ records: [{ id: '1', name: 'A', owner: 'Lin' }], total: 1 })),
    {
      tableId: 'wide-4k-single',
      columns: [
        { id: 'name', title: '姓名', field: 'name', width: 160 },
        { id: 'owner', title: '负责人', field: 'owner', width: 160 },
      ],
    },
  );
  await settled();
  const fourKNameTh = fourK.wrapper.get('th[data-column="name"]');
  vi.spyOn(fourKNameTh.element, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    width: 3716,
    top: 0,
    height: 40,
    right: 3716,
    bottom: 40,
    x: 0,
    y: 0,
    toJSON: () => {},
  });
  await fourKNameTh.get('[data-slot="column-resizer"]').trigger('pointerdown', { clientX: 3716 });
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 3728 }));
  window.dispatchEvent(new PointerEvent('pointerup', { clientX: 3728 }));
  await settled();
  expect((fourKNameTh.element as HTMLElement).style.width).toBe('3728px');
  const saved4k = JSON.parse(
    localStorage.getItem('gvueter-lite:table-layout:v1:wide-4k-single') ?? '{}',
  );
  expect(saved4k.widths?.name).toBe(3728);

  // 6. Column settings input shares the same max width rule (840 -> 750 -> 840)
  await fourK.wrapper.get('[data-slot="table-view-settings-trigger"]').trigger('click');
  await settled();
  const widthInput = document.body.querySelector<HTMLInputElement>('input[aria-label="姓名列宽"]')!;
  widthInput.value = '840';
  widthInput.dispatchEvent(new Event('change'));
  await settled();
  widthInput.value = '750';
  widthInput.dispatchEvent(new Event('change'));
  await settled();
  widthInput.value = '840';
  widthInput.dispatchEvent(new Event('change'));
  await settled();
  expect(widthInput.value).toBe('840');
  const savedSettings = JSON.parse(
    localStorage.getItem('gvueter-lite:table-layout:v1:wide-4k-single') ?? '{}',
  );
  expect(savedSettings.widths?.name).toBe(840);
});
