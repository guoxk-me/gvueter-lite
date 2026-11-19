import { expect, type Locator, type Page } from '@playwright/test';

// AI modified: drive the visible shadcn popup rather than bypassing it through native selectOption.
export async function chooseOption(page: Page, trigger: Locator, choice: string) {
  const labels: Record<string, string | RegExp> = {
    '': '全部',
    normal: /^(正常|正常数据|正常明细)$/,
    empty: /^(空数据|空明细)$/,
    slow: /^(慢速加载|慢速明细)$/,
    error: /^(加载失败|持续失败)$/,
    retryable: '首次失败，可重试',
    'read-failure': '列表读取失败',
    'save-rejected': '保存明确失败',
    'refresh-failure': '保存成功，刷新失败',
    unknown: '写入成功，响应丢失',
    'unknown-pending': '响应丢失，暂不能核实',
    'slow-save': '写入成功，延迟响应',
  };
  const name = labels[choice] ?? (/^\d+$/.test(choice) ? `${choice} 条／页` : choice);
  await trigger.click();
  const popup = page.getByRole('listbox');
  const option = popup.getByRole('option', { name, exact: true });
  await expect(option).toBeVisible();
  const selectedLabel = (await option.innerText()).trim();
  await option.click();
  await expect(popup).toBeHidden();
  await expect(trigger).toHaveText(selectedLabel);
}
