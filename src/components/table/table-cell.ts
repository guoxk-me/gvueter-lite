import type { DataTableColumn } from './types';

// AI modified: one cell reader shared by rendering, sorting accessors and CSV export.
export function readCellValue<T>(column: DataTableColumn<T>, row: T): unknown {
  return column.read ? column.read(row) : column.field ? row[column.field] : undefined;
}

export function cellText<T>(column: DataTableColumn<T>, row: T): string {
  const value = readCellValue(column, row);
  if (value === null || value === undefined || value === '') return '';
  return String(value);
}
