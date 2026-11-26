import { t } from '@/locales';
import type { DataTableColumn } from './types';

export interface TableHeading<T> {
  column: DataTableColumn<T>;
  colSpan: number;
  rowSpan: number;
  isGroup: boolean;
}
export interface TableDisplayRow<T> {
  record: T;
  id: string;
  depth: number;
  ancestors: readonly string[];
  hasChildren: boolean;
}
// AI modified: one traversal defines leaf order, header spans and validation for every table scene.
export function inspectColumns<T>(columns: readonly DataTableColumn<T>[]) {
  const leaves: DataTableColumn<T>[] = [];
  const levels: TableHeading<T>[][] = [];
  const ids = new Set<string>();
  function visit(branch: readonly DataTableColumn<T>[], depth: number): number {
    let count = 0;
    for (const column of branch) {
      if (ids.has(column.id)) throw new Error(t('table.errors.duplicateColumnId'));
      ids.add(column.id);
      if (column.width !== undefined && (!Number.isFinite(column.width) || column.width <= 0))
        throw new Error(t('table.errors.invalidColumnWidth'));
      if (column.fixed && !column.width) throw new Error(t('table.errors.fixedColumnNeedsWidth'));
      const isGroup = column.children !== undefined;
      if (isGroup && !column.children?.length)
        throw new Error(t('table.errors.groupNeedsChildren'));
      const colSpan = isGroup ? visit(column.children!, depth + 1) : 1;
      (levels[depth] ??= []).push({ column, colSpan, rowSpan: 1, isGroup });
      if (!isGroup) leaves.push(column);
      count += colSpan;
    }
    return count;
  }
  visit(columns, 0);
  levels.forEach((headings, depth) =>
    headings.forEach((heading) => {
      if (!heading.isGroup) heading.rowSpan = levels.length - depth;
    }),
  );
  return { leaves, levels };
}

// AI modified: reject duplicate/cyclic rows before rendering; hidden descendants keep stable IDs.
export function inspectRows<T>(
  records: readonly T[],
  rowId: (row: T) => string | number,
  getChildren?: (row: T) => readonly T[] | undefined,
): TableDisplayRow<T>[] {
  const rows: TableDisplayRow<T>[] = [];
  const ids = new Set<string>();
  function visit(branch: readonly T[], ancestors: readonly string[]) {
    for (const record of branch) {
      const id = String(rowId(record));
      if (ids.has(id)) throw new Error(t('table.errors.duplicateRowKey'));
      ids.add(id);
      const children = getChildren?.(record) ?? [];
      rows.push({
        record,
        id,
        depth: ancestors.length,
        ancestors,
        hasChildren: children.length > 0,
      });
      if (children.length) visit(children, [...ancestors, id]);
    }
  }
  visit(records, []);
  return rows;
}
