import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
const dictColumns = [
  { key: 'value', label: '键值', english: 'Value' },
  { key: 'label', label: '标签', english: 'Label' },
];
const dictImportSchema = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
  enabled: z.boolean().default(true),
});
import { inspectRows, readCsv } from './table-import';
it('preserves BOM, escaped quotes and embedded newlines, including trailing empty cells', () => {
  expect(readCsv('\uFEFFlabel,value,remark\r\n"a""b",x,"line1\nline2"\r\nz,y,')).toEqual([
    ['label', 'value', 'remark'],
    ['a"b', 'x', 'line1\nline2'],
    ['z', 'y', ''],
  ]);
  expect(() => readCsv('"unterminated')).toThrow();
});
it('matches language aliases and reports duplicates and invalid rows at original row numbers', () => {
  const rows = inspectRows(
    [
      ['键值', 'Label'],
      ['ok', 'first'],
      ['', ''],
      ['ok', 'again'],
      ['x', ''],
    ],
    dictColumns,
    dictImportSchema,
    'value',
  );
  expect(rows[0]?.record?.enabled).toBe(true);
  expect(rows[1]?.rowNumber).toBe(4);
  expect(rows[1]?.issues.value).toBeTruthy();
  expect(rows[2]?.issues.label).toBeTruthy();
  expect(() => inspectRows([['value', '键值']], dictColumns, dictImportSchema, 'value')).toThrow();
});
