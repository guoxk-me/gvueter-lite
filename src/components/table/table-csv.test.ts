import { expect, test } from 'vite-plus/test';
import { tableCsv } from './table-csv';

test('CSV preserves numbers and Unicode, escapes multiline fields and neutralizes formula text', () => {
  expect(
    tableCsv<{ amount: number; name: string }>(
      [
        { id: 'amount', title: '金额', field: 'amount' },
        { id: 'name', title: '名称', field: 'name' },
        { id: 'label', title: '标签', exportValue: () => '中文,"引号"\n换行' },
        { id: 'action', title: '操作' },
      ],
      [{ amount: -10, name: ' =1+2' }],
    ),
  ).toBe('\uFEFF"金额","名称","标签"\r\n"-10","\' =1+2","中文,""引号""\n换行"');
});
