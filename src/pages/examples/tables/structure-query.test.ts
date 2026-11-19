import { expect, test } from 'vite-plus/test';
import { QueryClient } from '@tanstack/vue-query';
import type { ListPreviewState } from './structure-query';
import {
  filterDepartments,
  matchesBusinessFilters,
  departments,
  exampleListQuery,
  performances,
  departmentQuery,
  waitForExample,
  orderAmount,
} from './structure-query';
import { inspectRows } from '@/components/table/table-structure';

test('order money uses grouping and fixed precision for zero, integers and fractions', () => {
  expect(orderAmount.format(0)).toBe('0.00');
  expect(orderAmount.format(1280)).toBe('1,280.00');
  expect(orderAmount.format(1280.5)).toBe('1,280.50');
  expect(orderAmount.format(1280.567)).toBe('1,280.57');
});

// AI modified: hierarchy filtering must retain context without mutating the original organization.
test('tree filtering keeps ancestors, matches IDs/owners and includes a matched branch', () => {
  const rows = (term: string) =>
    inspectRows(
      filterDepartments(term),
      (row) => row.id,
      (row) => row.children,
    ).map((row) => row.id);
  expect(rows(' 前端 ')).toEqual(['tech', 'engineering', 'frontend']);
  expect(rows('FRONTEND')).toEqual(['tech', 'engineering', 'frontend']);
  expect(rows('周宁')).toEqual(['tech', 'engineering', 'frontend']);
  expect(rows('研发部')).toEqual(['tech', 'engineering', 'frontend', 'backend']);
  expect(rows('not-found')).toEqual([]);
  expect(rows('   ')).toHaveLength(9);
  expect(departments[0]?.children?.[0]?.children).toHaveLength(2);
});
test('tree match markers distinguish actual hits from ancestor paths and included descendants', () => {
  const matches = (keyword: string) =>
    inspectRows(
      filterDepartments(keyword),
      (row) => row.id,
      (row) => row.children,
    )
      .filter((row) => row.record.isSearchMatch)
      .map((row) => row.id);
  expect(matches('前端')).toEqual(['frontend']);
  expect(matches(' FRONTEND ')).toEqual(['frontend']);
  expect(matches('周宁')).toEqual(['frontend']);
  expect(matches('研发部')).toEqual(['engineering']);
  expect(matches('不存在')).toEqual([]);
  expect(matches('   ')).toEqual([]);
  expect(departments.some((row) => row.isSearchMatch)).toBe(false);
});
test('example delay cancels promptly, including an already cancelled request', async () => {
  const controller = new AbortController();
  const pending = waitForExample(controller.signal, true);
  controller.abort(new Error('cancelled'));
  await expect(pending).rejects.toThrow('cancelled');
  await expect(waitForExample(controller.signal)).rejects.toThrow('cancelled');
});
test('example query keys isolate scenes and preserve submitted request contracts', () => {
  const request = {
    search: { keyword: '华东' },
    context: { state: 'normal' as const, run: 'demo-0' },
    page: 2,
    pageSize: 10,
    sort: { field: 'q1Actual', direction: 'desc' as const },
  };
  expect(exampleListQuery('session', 'quarter', performances, request).queryKey).toEqual([
    'session',
    'quarter',
    request,
  ]);
  expect(departmentQuery('session', request).queryKey).toEqual([
    'session',
    'department-example',
    request,
  ]);
  const nextRun = { ...request, context: { ...request.context, run: 'demo-1' } };
  expect(exampleListQuery('session', 'quarter', performances, nextRun).queryKey).not.toEqual(
    exampleListQuery('session', 'quarter', performances, request).queryKey,
  );
  expect(departmentQuery('session', nextRun).queryKey).not.toEqual(
    departmentQuery('session', request).queryKey,
  );
});

// AI modified: fail-once history must be local to a request/run; cancellation must not consume its first failure.
for (const scene of ['tree', 'list']) {
  test(`${scene} failure demos recover explicitly and replay independently`, async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } });
    const request = (state: ListPreviewState, run: string) => ({
      search: { keyword: '' },
      context: { state, run },
      page: 1,
      pageSize: 10,
      sort: null,
    });
    const query = (state: ListPreviewState, run: string) =>
      scene === 'tree'
        ? departmentQuery('session', request(state, run))
        : exampleListQuery('session', 'quarter', performances, request(state, run));
    try {
      const first = query('retryable', 'first');
      // Fetch each concrete query through its typed function; both scenes return a records collection.
      const read = async (options: ReturnType<typeof query>) => {
        const controller = new AbortController();
        return options.queryFn({
          client,
          queryKey: options.queryKey,
          signal: controller.signal,
          meta: undefined,
        });
      };
      await expect(read(first)).rejects.toThrow('首次加载失败');
      expect((await read(first)).records.length).toBeGreaterThan(0);
      expect((await read(first)).records.length).toBeGreaterThan(0);
      await expect(read(query('retryable', 'next'))).rejects.toThrow('首次加载失败');
      const persistent = query('error', 'persistent');
      await expect(read(persistent)).rejects.toThrow('持续失败演示');
      await expect(read(persistent)).rejects.toThrow('持续失败演示');
      const cancelled = query('retryable', 'cancelled');
      const controller = new AbortController();
      const pending = cancelled.queryFn({
        client,
        queryKey: cancelled.queryKey,
        signal: controller.signal,
        meta: undefined,
      });
      controller.abort(new Error('cancelled'));
      await expect(pending).rejects.toThrow('cancelled');
      await expect(read(cancelled)).rejects.toThrow('首次加载失败');
      expect((await read(cancelled)).records.length).toBeGreaterThan(0);
    } finally {
      client.clear();
    }
  });
}

// AI modified: filter boundaries and retained ancestors must not admit nonmatching business records.
test('business filters use AND and include the exact amount boundary', () => {
  const order = {
    id: 'boundary',
    owner: '林安',
    region: '上海',
    status: '待发货',
    channel: '企业直签',
    amount: 5000,
  };
  expect(
    matchesBusinessFilters(order, { owner: '林安', region: '上海', amountBand: '5000元及以上' }),
  ).toBe(true);
  expect(matchesBusinessFilters(order, { amountBand: '5000元以下' })).toBe(false);
  expect(matchesBusinessFilters({ ...order, amount: 4999.99 }, { amountBand: '5000元以下' })).toBe(
    true,
  );
  for (const filter of [
    { owner: '周宁' },
    { region: '杭州' },
    { status: '已完成' },
    { channel: '线上商城' },
  ])
    expect(matchesBusinessFilters(order, filter)).toBe(false);
  const archived = filterDepartments('', departments, { status: '已归档' });
  expect(archived.map((row) => row.id)).toEqual(['operations']);
  expect(archived[0]?.isSearchMatch).toBe(false);
  expect(archived[0]?.childCount).toBe(2);
  expect(archived[0]?.children?.map((row) => row.id)).toEqual(['archived']);
  expect(filterDepartments('技术', departments, { owner: '周宁' })).toEqual([]);
  expect(filterDepartments('', departments, { owner: '林安' })[0]?.children).toEqual([]);
});

// AI modified: date ranges are inclusive and multi-select choices OR together inside the AND filter set.
test('calendar and multiple payment filters include boundaries and combine correctly', () => {
  const order = {
    id: 'date-boundary',
    createdAt: '2026-11-10',
    updatedAt: '2026-11-17',
    paymentStatus: '部分收款',
    owner: '林安',
  };
  expect(matchesBusinessFilters(order, { updatedOn: '2026-11-17' })).toBe(true);
  expect(matchesBusinessFilters(order, { updatedOn: '2026-11-16' })).toBe(false);
  expect(matchesBusinessFilters(order, { createdPeriod: '2026-11-10 至 2026-11-10' })).toBe(true);
  expect(matchesBusinessFilters(order, { createdPeriod: '2026-11-09 至 2026-11-10' })).toBe(true);
  expect(matchesBusinessFilters(order, { createdPeriod: '2026-11-10 至 2026-11-11' })).toBe(true);
  expect(matchesBusinessFilters(order, { createdPeriod: '2026-11-11 至 2026-11-12' })).toBe(false);
  expect(matchesBusinessFilters(order, { createdPeriod: '2026-11-12 至 2026-11-10' })).toBe(false);
  expect(matchesBusinessFilters(order, { createdPeriod: '2026-11-10' })).toBe(false);
  expect(
    matchesBusinessFilters({ id: 'missing-date' }, { createdPeriod: '2026-11-10 至 2026-11-11' }),
  ).toBe(false);
  expect(
    matchesBusinessFilters(order, {
      paymentStatuses: '未收款、部分收款',
      createdPeriod: '2026-11-10 至 2026-11-11',
      owner: '林安',
    }),
  ).toBe(true);
  expect(matchesBusinessFilters(order, { paymentStatuses: '未收款、已结清' })).toBe(false);
  expect(
    matchesBusinessFilters(order, { paymentStatuses: '未收款、部分收款', owner: '陈晨' }),
  ).toBe(false);
  expect(
    matchesBusinessFilters(order, { paymentStatuses: '', createdPeriod: '', updatedOn: '' }),
  ).toBe(true);
  expect(
    matchesBusinessFilters(
      { ...order, createdAt: '2027-01-01' },
      { createdPeriod: '2026-12-31 至 2027-01-01' },
    ),
  ).toBe(true);
});
