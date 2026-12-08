import type { DataTableColumn } from './types';
import { readCellValue } from './table-cell';

// AI modified: quote CSV fields and neutralize formula-like text while preserving numeric business values.
export function csvCell(content: unknown): string {
  let text = content == null ? '' : String(content);
  if (typeof content === 'string' && /^(?:\s*[=+@＝＋＠－-]|[\t\r\n])/.test(text))
    text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function tableCsv<T>(columns: readonly DataTableColumn<T>[], records: readonly T[]): string {
  const fields = columns.filter((column) => column.field || column.read || column.exportValue);
  const lines = [fields.map((column) => csvCell(column.title)).join(',')];
  for (const row of records) {
    lines.push(
      fields
        .map((column) => {
          const content = column.exportValue
            ? column.exportValue(row)
            : (readCellValue(column, row) ?? '');
          return csvCell(content);
        })
        .join(','),
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function downloadTableCsv<T>(
  filename: string,
  columns: readonly DataTableColumn<T>[],
  records: readonly T[],
) {
  downloadBlob(
    filename + '.csv',
    new Blob([tableCsv(columns, records)], { type: 'text/csv;charset=utf-8' }),
  );
}
function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// AI modified: preserve text identifiers and check cancellation before presenting the workbook.
export async function downloadTableWorkbook<T>(
  filename: string,
  columns: readonly DataTableColumn<T>[],
  records: readonly T[],
  signal: AbortSignal,
) {
  const { default: write } = await import('write-excel-file/browser');
  signal.throwIfAborted();
  const fields = columns.filter((column) => column.field || column.read || column.exportValue);
  const sheet = [
    fields.map((column) => column.title),
    ...records.map((row) =>
      fields.map((column) => {
        const cell = column.exportValue ? column.exportValue(row) : readCellValue(column, row);
        return typeof cell === 'number' || typeof cell === 'boolean' ? cell : String(cell ?? '');
      }),
    ),
  ];
  const blob = await write(sheet).toBlob();
  signal.throwIfAborted();
  downloadBlob(filename + '.xlsx', blob);
}
