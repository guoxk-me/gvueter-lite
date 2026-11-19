import { expect, test } from 'vite-plus/test';
import { inspectColumns, inspectRows } from './table-structure';
import type { DataTableColumn } from './types';

interface Node {
  id: string;
  children?: Node[];
}
// AI modified: assert structural invariants rather than snapshots of header markup.
test('mixed-depth headers cover each leaf once and span the remaining levels', () => {
  const columns: DataTableColumn<Node>[] = [
    { id: 'id', title: '编号' },
    {
      id: 'year',
      title: '年度',
      children: [
        {
          id: 'quarter',
          title: '季度',
          children: [
            { id: 'target', title: '目标' },
            { id: 'actual', title: '实际' },
          ],
        },
        { id: 'total', title: '合计' },
      ],
    },
  ];
  const { leaves, levels } = inspectColumns(columns);
  expect(leaves.map((column) => column.id)).toEqual(['id', 'target', 'actual', 'total']);
  expect(
    levels.map((level) =>
      level.map(({ column, colSpan, rowSpan }) => [column.id, colSpan, rowSpan]),
    ),
  ).toEqual([
    [
      ['id', 1, 3],
      ['year', 3, 1],
    ],
    [
      ['quarter', 2, 1],
      ['total', 1, 2],
    ],
    [
      ['target', 1, 1],
      ['actual', 1, 1],
    ],
  ]);
});
test('nested duplicate columns, empty groups and invalid fixed widths fail explicitly', () => {
  expect(() =>
    inspectColumns([{ id: 'a', title: 'A', children: [{ id: 'a', title: 'B' }] }]),
  ).toThrow('表格列 ID 重复');
  expect(() => inspectColumns([{ id: 'a', title: 'A', children: [] }])).toThrow(
    '分组表头必须包含子列',
  );
  expect(() => inspectColumns([{ id: 'a', title: 'A', fixed: 'left' }])).toThrow(
    '固定列必须设置宽度',
  );
  expect(() => inspectColumns([{ id: 'a', title: 'A', width: -1 }])).toThrow('表格列宽必须为正数');
});
test('tree records preserve ancestor paths and distinguish empty children from branches', () => {
  const roots: Node[] = [
    { id: 'a', children: [{ id: 'b', children: [{ id: 'c', children: [] }] }] },
    { id: 'd' },
  ];
  const rows = inspectRows(
    roots,
    (row) => row.id,
    (row) => row.children,
  );
  expect(
    rows.map(({ id, depth, ancestors, hasChildren }) => ({ id, depth, ancestors, hasChildren })),
  ).toEqual([
    { id: 'a', depth: 0, ancestors: [], hasChildren: true },
    { id: 'b', depth: 1, ancestors: ['a'], hasChildren: true },
    { id: 'c', depth: 2, ancestors: ['a', 'b'], hasChildren: false },
    { id: 'd', depth: 0, ancestors: [], hasChildren: false },
  ]);
  expect(roots[0]?.children?.[0]?.id).toBe('b');
});
test('duplicate tree IDs and cyclic children cannot reach the renderer', () => {
  expect(() =>
    inspectRows<Node>(
      [{ id: 'a', children: [{ id: 'a' }] }],
      (row: Node) => row.id,
      (row) => row.children,
    ),
  ).toThrow('表格行键重复');
  const root: Node = { id: 'a' };
  root.children = [root];
  expect(() =>
    inspectRows(
      [root],
      (row) => row.id,
      (row) => row.children,
    ),
  ).toThrow('表格行键重复');
});
