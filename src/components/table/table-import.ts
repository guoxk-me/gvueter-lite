import type { z } from 'zod';
import type { ImportColumn } from '@/types/table-import';
import { csvCell } from './table-csv';
import { t } from '@/locales';
export interface ImportPreview<T> {
  rowNumber: number;
  cells: Record<string, string>;
  issues: Record<string, string>;
  record?: T;
}
export function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += char;
      continue;
    }
    if (char === ',') {
      row.push(cell);
      cell = '';
      closed = false;
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      closed = false;
    } else if (char === '"' && !closed && !cell) {
      quoted = true;
    } else if (closed || char === '"') {
      throw new Error(t('imports.csvInvalid'));
    } else cell += char;
  }
  if (quoted) throw new Error(t('imports.csvInvalid'));
  if (cell || row.length || closed) rows.push([...row, cell]);
  return rows;
}
export async function readImportFile(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new Error(t('imports.size'));
  const ext = file.name.split('.').at(-1)?.toLowerCase();
  if (ext === 'csv')
    return readCsv(await file.text()).map((row) =>
      row.map((cell) => cell.replace(/^'(?=\s*[=+@＝＋＠－-]|[\t\r\n])/u, '')),
    );
  if (ext === 'xlsx') {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(file, 1)).map((row) =>
      Array.from(row, (cell) =>
        cell === null ? '' : cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell),
      ),
    );
  }
  throw new Error(t('imports.format'));
}
export function inspectRows<T>(
  sheet: string[][],
  columns: readonly ImportColumn[],
  schema: z.ZodType<T>,
  uniqueKey: string,
): ImportPreview<T>[] {
  const header = sheet[0] ?? [];
  const keys = header.map(
    (title) =>
      columns.find((c) =>
        [c.key, c.label, c.english].some(
          (alias) => alias.toLowerCase() === title.trim().toLowerCase(),
        ),
      )?.key,
  );
  const recognized = keys.filter((key): key is string => !!key);
  const missing = columns.filter((c) => !c.optional && !keys.includes(c.key)).map((c) => c.key);
  if (missing.length || recognized.length !== new Set(recognized).size)
    throw new Error(t('imports.header') + ' ' + missing.join(', '));
  const seen = new Set<string>();
  const rows: ImportPreview<T>[] = [];
  sheet.slice(1).forEach((row, i) => {
    if (!row.some((cell) => cell.trim())) return;
    if (rows.length >= 500) throw new Error(t('imports.limit'));
    const cells: Record<string, string> = {};
    keys.forEach((key, j) => {
      if (key) cells[key] = (row[j] ?? '').trim();
    });
    const checked = schema.safeParse(cells);
    const issues: Record<string, string> = {};
    if (!checked.success)
      for (const issue of checked.error.issues) {
        issues[String(issue.path[0])] = issue.message;
      }
    const unique = uniqueKey === 'username' ? cells[uniqueKey]?.toLowerCase() : cells[uniqueKey];
    if (unique && seen.has(unique)) issues[uniqueKey] = t('imports.duplicate');
    if (checked.success && unique) seen.add(unique);
    rows.push({
      rowNumber: i + 2,
      cells,
      issues,
      record: checked.success && !Object.keys(issues).length ? checked.data : undefined,
    });
  });
  if (!rows.length) throw new Error(t('imports.empty'));
  return rows;
}
export async function downloadRows(
  name: string,
  headers: string[],
  rows: string[][],
  extension: 'xlsx' | 'csv',
) {
  const sheet = [headers, ...rows];
  if (extension === 'xlsx') {
    const { default: write } = await import('write-excel-file/browser');
    await write(sheet.map((row) => row.map((value) => ({ type: String, value })))).toFile(
      name + '.xlsx',
    );
    return;
  }
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + sheet.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
