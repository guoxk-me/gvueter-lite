import type { TableQuery, TableRequest } from '@/components/table';
import type { PreviewState } from './project-query';
export type ListPreviewState = PreviewState | 'retryable';
export interface ListPreview {
  state: ListPreviewState;
  run: string;
}
export interface KeywordSearch {
  keyword: string;
}
export interface BusinessSearch extends KeywordSearch {
  owner: string;
  status: string;
  region: string;
  channel: string;
  amountBand: string;
  updatedOn: string;
  createdPeriod: string;
  paymentStatuses: string;
}
export const businessSearchDefaults: BusinessSearch = {
  keyword: '',
  owner: '',
  status: '',
  region: '',
  channel: '',
  amountBand: '',
  updatedOn: '',
  createdPeriod: '',
  paymentStatuses: '',
};
// AI modified: independent business filters combine with AND before sorting and paging.
export function matchesBusinessFilters(
  row: {
    id: string;
    owner?: string;
    manager?: string;
    status?: string;
    isActive?: boolean;
    region?: string;
    channel?: string;
    amount?: number;
    updatedAt?: string;
    createdAt?: string;
    paymentStatus?: string;
  },
  search: Partial<BusinessSearch>,
) {
  // AI modified: calendar-only ISO dates compare without timezone shifts; ranges include both boundary days.
  const [start, end] = search.createdPeriod?.split(' 至 ') ?? [];
  return (
    (!search.updatedOn || row.updatedAt === search.updatedOn) &&
    (!search.createdPeriod ||
      Boolean(
        start &&
        end &&
        start <= end &&
        row.createdAt &&
        row.createdAt >= start &&
        row.createdAt <= end,
      )) &&
    (!search.paymentStatuses ||
      search.paymentStatuses.split('、').includes(row.paymentStatus ?? '')) &&
    (!search.owner || (row.owner ?? row.manager) === search.owner) &&
    (!search.status || (row.status ?? (row.isActive ? '正常' : '已归档')) === search.status) &&
    (!search.region || row.region === search.region) &&
    (!search.channel || row.channel === search.channel) &&
    (!search.amountBand ||
      (search.amountBand === '5000元以下' ? (row.amount ?? 0) < 5000 : (row.amount ?? 0) >= 5000))
  );
}
export interface Department {
  id: string;
  name: string;
  manager: string;
  members: number;
  isActive: boolean;
  isSearchMatch?: boolean;
  children?: Department[];
  childCount?: number;
}
export const departments: Department[] = [
  {
    id: 'tech',
    name: '技术中心',
    manager: '林安',
    members: 28,
    isActive: true,
    children: [
      {
        id: 'engineering',
        name: '研发部',
        manager: '陈晨',
        members: 20,
        isActive: true,
        children: [
          { id: 'frontend', name: '前端团队', manager: '周宁', members: 8, isActive: true },
          { id: 'backend', name: '后端团队', manager: '许言', members: 12, isActive: true },
        ],
      },
      { id: 'quality', name: '质量保障部', manager: '陆青', members: 8, isActive: true },
    ],
  },
  {
    id: 'operations',
    name: '运营中心',
    manager: '顾言',
    members: 10,
    isActive: true,
    children: [
      { id: 'customer', name: '客户服务组', manager: '沈星', members: 10, isActive: true },
      { id: 'archived', name: '历史项目组', manager: '未分配', members: 0, isActive: false },
    ],
  },
  { id: 'office', name: '行政办公室', manager: '叶林', members: 3, isActive: true },
];
export interface TeamPerformance {
  id: string;
  name: string;
  manager: string;
  region: string;
  q1Target: number;
  q1Actual: number;
  q2Target: number;
  q2Actual: number;
  updatedAt: string;
}
export const performances: TeamPerformance[] = Array.from({ length: 16 }, (_, index) => ({
  id: `TEAM-${String(index + 1).padStart(2, '0')}`,
  name: `${['华东', '华南', '华北', '西南'][index % 4]}业务 ${Math.floor(index / 4) + 1} 组`,
  manager: ['林安', '陈晨', '周宁', '许言'][index % 4]!,
  region: ['华东', '华南', '华北', '西南'][index % 4]!,
  q1Target: 100 + index * 10,
  q1Actual: 80 + index * 13,
  q2Target: 120 + index * 12,
  q2Actual: 90 + index * 14,
  updatedAt: `2026-11-${String(17 - (index % 7)).padStart(2, '0')}`,
}));
export interface ExampleOrder {
  id: string;
  customer: string;
  owner: string;
  region: string;
  amount: number;
  status: string;
  createdAt: string;
  address: string;
  remark: string;
  channel: string;
  paymentStatus: string;
}
// AI modified: all order amounts share grouping and two decimal places without changing numeric sorting.
export const orderAmount = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const orders: ExampleOrder[] = Array.from({ length: 32 }, (_, index) => ({
  id: `ORD-${String(index + 1).padStart(3, '0')}`,
  customer: `${['远山科技', '长风商贸', '星河设计', '青禾文化'][index % 4]} ${Math.floor(index / 4) + 1}`,
  owner: ['林安', '陈晨', '周宁', '许言'][index % 4]!,
  region: ['上海', '杭州', '深圳', '北京'][index % 4]!,
  amount: 1280 + index * 350,
  channel: ['企业直签', '线上商城', '渠道合作'][Math.floor(index / 4) % 3]!,
  paymentStatus: ['未收款', '部分收款', '已结清'][index % 3]!,
  status: index % 3 === 0 ? '待发货' : '已完成',
  createdAt: `2026-11-${String(17 - (index % 14)).padStart(2, '0')}`,
  address: `${['上海市浦东新区', '杭州市西湖区', '深圳市南山区', '北京市海淀区'][index % 4]}示例路 ${index + 1} 号`,
  remark: index % 4 === 0 ? '请在工作日送达，送达前联系收件人确认。' : '—',
}));
// AI modified: abortable local reads exercise slow/error states without writing business records.
export async function waitForExample(signal: AbortSignal, slow = false) {
  await new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(
      () => {
        signal.removeEventListener('abort', abort);
        resolve();
      },
      slow ? 1400 : 180,
    );
    signal.addEventListener('abort', abort, { once: true });
  });
}
export function filterDepartments(
  keyword: string,
  branch: readonly Department[] = departments,
  search: Partial<BusinessSearch> = {},
): Department[] {
  const term = keyword.trim().toLocaleLowerCase();
  const hasBusinessFilters = Boolean(search.owner || search.status);
  if (!term && !hasBusinessFilters) return [...branch];
  // AI modified: retain matching branch descendants but mark only records that independently match the applied keyword.
  function visit(departments: readonly Department[], hasMatchedAncestor: boolean): Department[] {
    return departments.flatMap((department) => {
      const isSearchMatch =
        `${department.id} ${department.name} ${department.manager}`
          .toLocaleLowerCase()
          .includes(term) && matchesBusinessFilters(department, search);
      const children = visit(
        department.children ?? [],
        !hasBusinessFilters && (hasMatchedAncestor || isSearchMatch),
      );
      return hasMatchedAncestor || isSearchMatch || children.length
        ? [
            {
              ...department,
              isSearchMatch,
              childCount: department.childCount ?? department.children?.length ?? 0,
              children: department.children ? children : undefined,
            },
          ]
        : [];
    });
  }
  return visit(branch, false);
}
function sortDepartments(branch: readonly Department[], direction: number): Department[] {
  return [...branch]
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') * direction)
    .map((department) => ({
      ...department,
      children: department.children ? sortDepartments(department.children, direction) : undefined,
    }));
}
export function departmentQuery(
  identity: string,
  request: TableRequest<KeywordSearch & Partial<BusinessSearch>, ListPreview>,
): TableQuery<Department> {
  // AI modified: each query/demo run fails once independently and explicit retry can recover.
  let hasFailed = false;
  return {
    queryKey: [identity, 'department-example', request],
    queryFn: async ({ signal }) => {
      await waitForExample(signal, request.context.state === 'slow');
      if (
        request.context.state === 'error' ||
        (request.context.state === 'retryable' && !hasFailed)
      ) {
        hasFailed = true;
        throw new Error(
          request.context.state === 'retryable'
            ? '部门首次加载失败，请重试。'
            : '部门持续失败演示，请恢复正常列表。',
        );
      }
      let records =
        request.context.state === 'empty'
          ? []
          : filterDepartments(request.search.keyword, departments, request.search);
      if (request.sort?.field === 'name')
        records = sortDepartments(records, request.sort.direction === 'asc' ? 1 : -1);
      return { records, total: records.length };
    },
  };
}
export function exampleListQuery<T extends { id: string }>(
  identity: string,
  scene: string,
  records: readonly T[],
  request: TableRequest<KeywordSearch & Partial<BusinessSearch>, ListPreview>,
): TableQuery<T> {
  // AI modified: failure history belongs to this request, never to shared business caching.
  let hasFailed = false;
  return {
    queryKey: [identity, scene, request],
    queryFn: async ({ signal }) => {
      await waitForExample(signal, request.context.state === 'slow');
      if (
        request.context.state === 'error' ||
        (request.context.state === 'retryable' && !hasFailed)
      ) {
        hasFailed = true;
        throw new Error(
          request.context.state === 'retryable'
            ? '列表首次加载失败，请重试。'
            : '列表持续失败演示，请恢复正常列表。',
        );
      }
      const term = request.search.keyword.trim().toLocaleLowerCase();
      const matches =
        request.context.state === 'empty'
          ? []
          : records.filter(
              (row) =>
                Object.values(row).join(' ').toLocaleLowerCase().includes(term) &&
                matchesBusinessFilters(row, request.search),
            );
      const field = request.sort?.field as keyof T | undefined;
      if (field)
        matches.sort((a, b) => {
          const left = a[field],
            right = b[field];
          return (
            (typeof left === 'number' && typeof right === 'number'
              ? left - right
              : String(left).localeCompare(String(right), 'zh-CN')) *
            (request.sort?.direction === 'desc' ? -1 : 1)
          );
        });
      return {
        records: matches.slice(
          (request.page - 1) * request.pageSize,
          request.page * request.pageSize,
        ),
        total: matches.length,
      };
    },
  };
}
