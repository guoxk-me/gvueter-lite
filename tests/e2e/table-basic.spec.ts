import { chooseOption } from './select-option.js';
import { expect, test, type Page } from '@playwright/test';

// AI modified: isolate table scenarios so one failed interaction cannot hide later coverage.
test.beforeEach(async ({ page }) => {
  await page.goto('/login?redirect=/components/tables');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await expect(page.getByText('PRJ-001', { exact: true })).toBeVisible();
});

async function expectPage(page: Page, total: number, current: number, count: number) {
  await expect(page.getByRole('status').filter({ hasText: /共 \d+ 条/ })).toContainText(
    `共 ${total} 条 · 第 ${current} /`,
  );
  await expect(page.locator('tbody button[role="checkbox"]')).toHaveCount(count);
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
}
async function search(page: Page, keyword: string) {
  await page.getByLabel('项目关键词', { exact: true }).fill(keyword);
  await page.getByRole('button', { name: '查询', exact: true }).click();
}
const nextPage = (page: Page) => page.getByRole('button', { name: '下一页', exact: true });
const previousPage = (page: Page) => page.getByRole('button', { name: '上一页', exact: true });

test('pagination visits every page forward and backward with correct boundaries', async ({
  page,
}) => {
  await expectPage(page, 36, 1, 10);
  await expect(previousPage(page)).toBeDisabled();
  for (const [current, first, last, count] of [
    [2, '011', '020', 10],
    [3, '021', '030', 10],
    [4, '031', '036', 6],
  ] as const) {
    await nextPage(page).click();
    await expectPage(page, 36, current, count);
    await expect(page.getByText(`PRJ-${first}`, { exact: true })).toBeVisible();
    await expect(page.getByText(`PRJ-${last}`, { exact: true })).toBeVisible();
  }
  await expect(nextPage(page)).toBeDisabled();
  for (const [current, first] of [
    [3, '021'],
    [2, '011'],
    [1, '001'],
  ] as const) {
    await previousPage(page).click();
    await expectPage(page, 36, current, 10);
    await expect(page.getByText(`PRJ-${first}`, { exact: true })).toBeVisible();
    await expect(nextPage(page)).toBeEnabled();
  }
  await expect(previousPage(page)).toBeDisabled();
});

// AI modified: verify the Reka pager and its portalled size picker through their keyboard controls.
test('pager exposes the current page and supports a compact keyboard page-size change', async ({
  page,
}) => {
  const secondPage = page.getByRole('button', { name: '第 2 页', exact: true });
  await secondPage.focus();
  await secondPage.press('Enter');
  await expectPage(page, 36, 2, 10);
  await expect(secondPage).toHaveAttribute('aria-current', 'page');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(secondPage).toHaveCount(0);
  const size = page.getByRole('combobox', { name: '每页条数' });
  await size.focus();
  await size.press('Enter');
  const largerSize = page.getByRole('option', { name: '20 条／页' });
  await expect(largerSize).toBeVisible();
  // AI modified: measure the target after the popover finishes its opening scale transition.
  await expect
    .poll(async () => (await largerSize.boundingBox())?.height ?? 0)
    .toBeGreaterThanOrEqual(44);
  await page.keyboard.press('ArrowDown');
  await expect(largerSize).toBeFocused();
  await page.keyboard.press('Enter');
  await expectPage(page, 36, 1, 20);
  await expect(size).toBeFocused();
});

test('keyword drafts wait for submission and search supports name owner ID whitespace and Enter', async ({
  page,
}) => {
  await page.getByLabel('项目关键词', { exact: true }).fill('客户服务平台');
  await nextPage(page).click();
  await expectPage(page, 36, 2, 10);
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expectPage(page, 36, 2, 10);
  await page.getByLabel('项目关键词', { exact: true }).press('Enter');
  await expectPage(page, 6, 1, 6);
  await expect(page.locator('tbody tr').filter({ hasText: '客户服务平台' })).toHaveCount(6);
  await search(page, '林安');
  await expectPage(page, 9, 1, 9);
  await expect(page.getByRole('cell', { name: '林安', exact: true })).toHaveCount(9);
  await search(page, '  prj-004  ');
  await expectPage(page, 1, 1, 1);
  await expect(page.getByText('PRJ-004', { exact: true })).toBeVisible();
  await expect(previousPage(page)).toBeDisabled();
  await expect(nextPage(page)).toBeDisabled();
  await search(page, '不存在的项目');
  await expectPage(page, 0, 1, 0);
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await search(page, '   ');
  await expectPage(page, 36, 1, 10);
});

test('combined filters reset page and recover from zero matches and reset drafts', async ({
  page,
}) => {
  await nextPage(page).click();
  await expectPage(page, 36, 2, 10);
  await page.getByRole('switch').check();
  await search(page, '许言');
  await expectPage(page, 0, 1, 0);
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(previousPage(page)).toBeDisabled();
  await expect(nextPage(page)).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: '选择当前页', exact: true })).toBeDisabled();
  await search(page, '客户服务平台');
  await expectPage(page, 6, 1, 6);
  await expect(page.getByRole('cell', { name: '进行中', exact: true })).toHaveCount(6);
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expectPage(page, 36, 1, 10);
  await expect(page.getByLabel('项目关键词', { exact: true })).toHaveValue('');
  await expect(page.getByRole('switch')).not.toBeChecked();
  await page.getByRole('switch').check();
  await search(page, '');
  await expectPage(page, 27, 1, 10);
  await nextPage(page).click();
  await expectPage(page, 27, 2, 10);
  await nextPage(page).click();
  await expectPage(page, 27, 3, 7);
  await expect(page.getByText('已归档', { exact: true })).toHaveCount(0);
  await expect(nextPage(page)).toBeDisabled();
});

test('sorting cycles ascend descend none and survives paging filtering and refresh', async ({
  page,
}) => {
  const dates = page.getByRole('button', { name: /^最近更新/ });
  const names = page.getByRole('button', { name: /^项目名称/ });
  await nextPage(page).click();
  await expectPage(page, 36, 2, 10);
  await dates.click();
  await expectPage(page, 36, 1, 10);
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-014');
  await expect(page.getByRole('columnheader').filter({ hasText: '最近更新' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await dates.click();
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-001');
  await expect(page.getByRole('columnheader').filter({ hasText: '最近更新' })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  await nextPage(page).click();
  await expectPage(page, 36, 2, 10);
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-018');
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expectPage(page, 36, 2, 10);
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-018');
  await search(page, '客户服务平台');
  await expectPage(page, 6, 1, 6);
  await expect(page.locator('tbody tr').last()).toContainText('PRJ-013');
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expectPage(page, 36, 1, 10);
  await dates.click();
  await expect(page.getByRole('columnheader').filter({ hasText: '最近更新' })).toHaveAttribute(
    'aria-sort',
    'none',
  );
  await expect(page.locator('tbody tr').nth(1)).toContainText('PRJ-002');
  await names.click();
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-001');
  await expect(page.locator('tbody tr').nth(1)).toContainText('PRJ-007');
  await names.click();
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-036');
  await dates.click();
  await expect(page.locator('tbody tr').first()).toContainText('PRJ-014');
  await expect(page.getByRole('columnheader').filter({ hasText: '项目名称' })).toHaveAttribute(
    'aria-sort',
    'none',
  );
});

test('page size resets from later pages and respects exact and partial last pages', async ({
  page,
}) => {
  await nextPage(page).click();
  await expectPage(page, 36, 2, 10);
  const size = page.getByLabel('每页条数', { exact: true });
  await chooseOption(page, size, '20');
  await expectPage(page, 36, 1, 20);
  await expect(previousPage(page)).toBeDisabled();
  await nextPage(page).click();
  await expectPage(page, 36, 2, 16);
  await expect(page.getByText('PRJ-021', { exact: true })).toBeVisible();
  await expect(nextPage(page)).toBeDisabled();
  await previousPage(page).click();
  await expectPage(page, 36, 1, 20);
  await chooseOption(page, size, '50');
  await expectPage(page, 36, 1, 36);
  await expect(nextPage(page)).toBeDisabled();
  await expect(previousPage(page)).toBeDisabled();
  await chooseOption(page, size, '10');
  await search(page, 'PRJ-01');
  await expectPage(page, 10, 1, 10);
  await expect(nextPage(page)).toBeDisabled();
});

test('partial selection is visible and selection stays on the current query page', async ({
  page,
}) => {
  const all = page.getByRole('checkbox', { name: '选择当前页', exact: true });
  await page.getByRole('checkbox', { name: '选择 PRJ-001', exact: true }).check();
  await expect(all).toHaveAttribute('aria-checked', 'mixed');
  await all.check();
  await expect(page.getByText('已选择 10 项（当前页）')).toBeVisible();
  await all.uncheck();
  await expect(page.getByText(/已选择 \d+ 项/)).toHaveCount(0);
  for (const action of ['page', 'sort', 'size', 'search', 'reset'] as const) {
    await page.locator('tbody button[role="checkbox"]').first().check();
    if (action === 'page') await nextPage(page).click();
    if (action === 'sort') await page.getByRole('button', { name: /^最近更新/ }).click();
    if (action === 'size')
      await chooseOption(page, page.getByLabel('每页条数', { exact: true }), '20');
    if (action === 'search') await search(page, '客户服务平台');
    if (action === 'reset') await page.getByRole('button', { name: '重置', exact: true }).click();
    await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
    await expect(page.getByText(/已选择 \d+ 项/)).toHaveCount(0);
    await expect(page.locator('tbody button[aria-checked="true"]')).toHaveCount(0);
  }
  await page.locator('tbody button[role="checkbox"]').first().check();
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
  await expect(page.getByText('已选择 1 项（当前页）')).toBeVisible();
  await page.getByRole('button', { name: '取消选择', exact: true }).click();
  await expect(all).not.toBeChecked();
});

for (const width of [320, 390]) {
  test(`mobile ${width}px can search sort and paginate without widening the page`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
    await expect(page.getByRole('button', { name: '查询', exact: true })).toHaveCSS(
      'height',
      '44px',
    );
    expect((await page.getByRole('switch').boundingBox())!.height).toBeLessThan(24);
    await nextPage(page).click();
    await expectPage(page, 36, 2, 10);
    await previousPage(page).click();
    await expectPage(page, 36, 1, 10);
    await page.getByRole('button', { name: /^最近更新/ }).click();
    await expect(page.locator('tbody tr').first()).toContainText('PRJ-014');
    await search(page, 'PRJ-004');
    await expectPage(page, 1, 1, 1);
    await expect(page.getByText('PRJ-004', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '重置', exact: true }).click();
    await expectPage(page, 36, 1, 10);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
  });
}

// AI modified: assert visible geometry and hit targets, not merely that offscreen state text exists in the DOM.
for (const width of [320, 390]) {
  test(`mobile ${width}px empty results and reset stay centered after horizontal scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const viewport = page.locator('[data-slot="table-viewport"]');
    const scroll = page.locator('[data-slot="table-container"]');
    await scroll.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await search(page, '不存在的项目');
    await expectPage(page, 0, 1, 0);
    const empty = page.getByText('暂无结果', { exact: true });
    const reset = page.getByRole('button', { name: '重置筛选', exact: true });
    await reset.scrollIntoViewIfNeeded();
    const bounds = (await viewport.boundingBox())!;
    const text = (await empty.boundingBox())!;
    expect(text.x).toBeGreaterThanOrEqual(bounds.x);
    expect(text.x + text.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    expect(Math.abs(text.x + text.width / 2 - bounds.x - bounds.width / 2)).toBeLessThan(1);
    await reset.click();
    await expectPage(page, 36, 1, 10);
  });
}

// AI modified: check actual bounds after viewport and filter changes, including a one-row result.
test('fill height follows the available page area and keeps sparse results full height', async ({
  page,
}) => {
  const main = page.getByRole('main');
  const list = page.getByRole('region', { name: '项目列表', exact: true });
  const rowsViewport = list.locator('[data-slot="table-container"]');
  async function expectPageFit() {
    await expect
      .poll(() => main.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(() =>
        list.evaluate((el) => {
          const main = el.closest('main')!;
          const bottom =
            main.getBoundingClientRect().bottom - parseFloat(getComputedStyle(main).paddingBottom);
          return Math.abs(el.getBoundingClientRect().bottom - bottom);
        }),
      )
      .toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectPageFit();
  const tallHeight = (await rowsViewport.boundingBox())!.height;
  await page.setViewportSize({ width: 1440, height: 700 });
  await expectPageFit();
  await expect
    .poll(async () => (await rowsViewport.boundingBox())!.height)
    .toBeCloseTo(tallHeight - 200, 0);
  const beforeSearch = (await rowsViewport.boundingBox())!.height;
  await search(page, 'PRJ-001');
  await expectPage(page, 1, 1, 1);
  await expectPageFit();
  const filteredHeight = (await rowsViewport.boundingBox())!.height;
  expect(filteredHeight).toBeLessThan(beforeSearch);
  expect(filteredHeight).toBeGreaterThan(120);
  expect(
    await rowsViewport.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
});

for (const width of [390, 1440]) {
  test(`pagination at ${width}px stays reachable and returns to the new page's start`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const footer = page.locator('[data-slot="table-pagination"]');
    await chooseOption(page, page.getByLabel('每页条数', { exact: true }), '20');
    await expectPage(page, 36, 1, 20);
    await expect(nextPage(page)).toBeInViewport();
    await expect(footer).toContainText('第 1 / 2 页');
    await expect(footer).toContainText('1–20 条');
    const main = page.getByRole('main');
    await expect
      .poll(() => main.evaluate((element) => element.scrollHeight - element.clientHeight))
      .toBeLessThanOrEqual(1);
    await page.locator('[data-slot="table-container"]').evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(page.getByText('PRJ-020', { exact: true })).toBeInViewport();
    const last = (await page.locator('tbody tr').last().boundingBox())!;
    const pagination = (await footer.boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(pagination.y);
    await nextPage(page).click();
    await expectPage(page, 36, 2, 16);
    await expect(page.getByRole('button', { name: /^项目名称/ })).toBeInViewport();
    await expect(page.getByText('PRJ-021', { exact: true })).toBeInViewport();
    await expect(footer).toContainText('第 2 / 2 页');
    await expect(footer).toContainText('21–36 条');
    await expect(nextPage(page)).toBeDisabled();
    await previousPage(page).click();
    await expectPage(page, 36, 1, 20);
    await expect(page.getByText('PRJ-001', { exact: true })).toBeInViewport();
    await chooseOption(page, page.getByLabel('每页条数', { exact: true }), '50');
    await expectPage(page, 36, 1, 36);
    await expect(footer).toContainText('第 1 / 1 页');
    await expect(footer).toContainText('1–36 条');
    await expect(nextPage(page)).toBeInViewport();
    await expect(nextPage(page)).toBeDisabled();
  });
}

// AI modified: selection controls must reserve their geometry and remain visually tied to selected rows.
for (const width of [320, 390, 1440]) {
  test(`selection at ${width}px keeps the toolbar stable through select all and clear`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('button', { name: /^项目名称/ })).toHaveCSS(
      'height',
      width < 768 ? '44px' : '32px',
    );
    const viewport = page.locator('[data-slot="table-viewport"]');
    const before = await viewport.evaluate((element) => (element as HTMLElement).offsetTop);
    const first = page.locator('tbody tr').first();
    const background = await first.evaluate((element) => getComputedStyle(element).backgroundColor);
    const cancel = page.getByRole('button', { name: '取消选择', exact: true });
    await expect(cancel).toHaveCount(0);
    await page.getByRole('checkbox', { name: '选择 PRJ-001', exact: true }).check();
    await expect(first).toHaveAttribute('data-state', 'selected');
    await page.getByRole('heading', { name: '项目列表', exact: true }).hover();
    await expect
      .poll(() => first.evaluate((element) => getComputedStyle(element).backgroundColor))
      .not.toBe(background);
    await expect(page.getByText('已选择 1 项（当前页）', { exact: true })).toBeVisible();
    expect(await viewport.evaluate((element) => (element as HTMLElement).offsetTop)).toBe(before);
    await page.getByRole('checkbox', { name: '选择当前页', exact: true }).check();
    await expect(page.getByText('已选择 10 项（当前页）', { exact: true })).toBeVisible();
    expect(await viewport.evaluate((element) => (element as HTMLElement).offsetTop)).toBe(before);
    await cancel.click();
    await expect(cancel).toHaveCount(0);
    await expect(page.locator('tbody tr[data-state="selected"]')).toHaveCount(0);
    expect(await viewport.evaluate((element) => (element as HTMLElement).offsetTop)).toBe(before);
  });
}

test('editing filters leaves rows unchanged until query and keeps the page free of demo controls', async ({
  page,
}) => {
  await page.getByRole('switch').check();
  await expectPage(page, 36, 1, 10);
  await expect(page.getByText('条件已修改，查询后生效')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '查看状态示例' })).toHaveCount(0);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expectPage(page, 27, 1, 10);
});

// AI modified: labels share one row, while compact switches sit at the center of the input row.
test('query controls and switch labels align on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 900 });
  const input = (await page.getByLabel('项目关键词', { exact: true }).boundingBox())!;
  const query = (await page.getByRole('button', { name: '查询', exact: true }).boundingBox())!;
  const toggle = (await page.getByRole('switch').boundingBox())!;
  const labels = await page
    .locator('form [data-slot="field-label"]')
    .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().y));
  expect(Math.abs(labels[0]! - labels[1]!)).toBeLessThan(1);
  expect(Math.abs(input.y - query.y)).toBeLessThan(1);
  expect(Math.abs(input.y + input.height / 2 - toggle.y - toggle.height / 2)).toBeLessThan(1);
});

test('column settings persist, preserve selection and reset only this table', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('checkbox', { name: '选择 PRJ-001', exact: true }).check();
  const settings = page.getByRole('button', { name: '视图', exact: true });
  await settings.click();
  const dialog = page.getByRole('dialog', { name: '视图设置' });
  await expect(dialog.getByRole('checkbox', { name: '显示项目名称' })).toBeDisabled();
  await dialog.getByRole('checkbox', { name: '显示负责人' }).uncheck();
  await dialog.getByRole('button', { name: '上移状态' }).press('Enter');
  await dialog.getByLabel('状态列宽').fill('230');
  await dialog.getByLabel('状态列宽').press('Tab');
  await dialog.getByRole('button', { name: '完成' }).click();
  const heads = page.locator('thead th[data-column]');
  await expect(heads).toHaveText(['项目名称', '状态', '所属团队', '最近更新']);
  await expect(page.getByRole('checkbox', { name: '选择 PRJ-001', exact: true })).toBeChecked();
  await page.reload();
  await expect(heads).toHaveText(['项目名称', '状态', '所属团队', '最近更新']);
  await expect(page.locator('thead th[data-column="status"]')).toHaveCSS('width', '230px');
  await settings.click();
  await expect(dialog.getByLabel('状态列宽')).toHaveValue('230');
  await dialog.getByRole('button', { name: '恢复默认布局' }).click();
  await dialog.press('Escape');
  await expect(settings).toBeFocused();
  await expect(heads).toHaveText(['项目名称', '负责人', '所属团队', '状态', '最近更新']);
});

test('CSV downloads contain the selected scope, visible columns and applied search', async ({
  page,
}) => {
  await page.getByRole('switch').check();
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expectPage(page, 27, 1, 10);
  await page.getByRole('button', { name: '跳转页码' }).click();
  await page.getByLabel('目标页码').fill('3');
  await page.getByLabel('目标页码').press('Enter');
  await expectPage(page, 27, 3, 7);
  await page.getByLabel('项目关键词', { exact: true }).fill('尚未提交的条件');
  await page.getByRole('button', { name: '视图', exact: true }).click();
  await page.getByRole('checkbox', { name: '显示所属团队' }).uncheck();
  await page.getByRole('button', { name: '完成' }).click();
  await page.locator('tbody tr').first().getByRole('checkbox').check();
  for (const [scope, count] of [
    ['当前页', 7],
    ['已选记录', 1],
    ['全部筛选结果', 27],
  ] as const) {
    await page.getByRole('button', { name: '导出 CSV' }).click();
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: new RegExp('^' + scope) }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    const lines = Buffer.concat(chunks).toString('utf8').split('\r\n');
    expect(lines).toHaveLength(count + 1);
    expect(lines[0]).toBe('\uFEFF"项目名称","负责人","状态","最近更新"');
    expect(lines.slice(1).every((line) => line.includes('进行中'))).toBe(true);
    await expectPage(page, 27, 3, 7);
  }
  await expect(page.getByLabel('项目关键词', { exact: true })).toHaveValue('尚未提交的条件');
});

test('bulk archive and restore confirm eligible targets and retain other selected rows', async ({
  page,
}) => {
  const first = page.locator('tr[data-row-id="PRJ-001"]');
  const archived = page.locator('tr[data-row-id="PRJ-004"]');
  await first.getByRole('checkbox').check();
  await archived.getByRole('checkbox').check();
  const bar = page.locator('[data-slot="table-selection-bar"]');
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: '归档项目', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('1 条符合条件');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(first).toContainText('进行中');
  await bar.getByRole('button', { name: '归档项目', exact: true }).click();
  await page.getByRole('button', { name: '确认归档项目', exact: true }).click();
  await expect(first).toContainText('已归档');
  await expect(first.getByRole('checkbox')).not.toBeChecked();
  await expect(archived.getByRole('checkbox')).toBeChecked();
  await page.reload();
  await expect(first).toContainText('已归档');
  await first.getByRole('checkbox').check();
  await bar.getByRole('button', { name: '恢复进行中', exact: true }).click();
  await page.getByRole('button', { name: '确认恢复进行中', exact: true }).click();
  await expect(first).toContainText('进行中');
});

test('bulk write failure retains confirmation and selected rows for a safe retry', async ({
  page,
}) => {
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, content) {
      if (key.startsWith('gvueter-lite:project-statuses:')) {
        Storage.prototype.setItem = write;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return write.call(this, key, content);
    };
  });
  const first = page.locator('tr[data-row-id="PRJ-001"]');
  await first.getByRole('checkbox').check();
  await page
    .locator('[data-slot="table-selection-bar"]')
    .getByRole('button', { name: '归档项目', exact: true })
    .click();
  const confirm = page.getByRole('button', { name: '确认归档项目', exact: true });
  await confirm.click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('项目状态未保存');
  await expect(first).toContainText('进行中');
  await expect(first.locator('[role="checkbox"]')).toHaveAttribute('aria-checked', 'true');
  await confirm.click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(first).toContainText('已归档');
  await expect(first.getByRole('checkbox')).not.toBeChecked();
});

test('direct header drag reorder, edge resize, quick pin, density and row drag reorder work end-to-end', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const heads = page.locator('thead th[data-column]');
  await expect(heads).toHaveText(['项目名称', '负责人', '所属团队', '状态', '最近更新']);

  // 1. Direct header column drag reorder: drag "状态" before "负责人"
  await page.locator('th[data-column="status"]').dragTo(page.locator('th[data-column="owner"]'));
  await expect(heads).toHaveText(['项目名称', '状态', '负责人', '所属团队', '最近更新']);

  // 2. Direct header column edge resize: drag "状态" resizer +60px from its actual rendered width
  const statusHead = page.locator('th[data-column="status"]');
  const initialStatusWidth = (await statusHead.boundingBox())!.width;
  const resizer = statusHead.locator('[data-slot="column-resizer"]');
  const box = (await resizer.boundingBox())!;
  const initialRightEdge = (await page.locator('table').boundingBox())!.width;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(statusHead).toHaveCSS('width', `${Math.round(initialStatusWidth + 60)}px`);
  const nextRightEdge = (await page.locator('table').boundingBox())!.width;
  expect(nextRightEdge).toBeGreaterThanOrEqual(initialRightEdge + 55);

  // 3. Handle-only row drag reorder: drag row PRJ-002 handle onto PRJ-001
  const firstRow = page.locator('tbody tr[data-row-id]').first();
  await expect(firstRow).toHaveAttribute('data-row-id', 'PRJ-001');
  await page
    .locator('tbody tr[data-row-id="PRJ-002"] [data-slot="row-drag-handle"]')
    .dragTo(page.locator('tbody tr[data-row-id="PRJ-001"]'));
  await expect(page.locator('tbody tr[data-row-id]').first()).toHaveAttribute(
    'data-row-id',
    'PRJ-002',
  );

  // 4. View settings dialog reflects changes, switches density and explicit left/right pinning, preserves leading sticky offset, and resets all
  await page.getByRole('button', { name: '视图', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '视图设置' });
  await expect(dialog.getByLabel('状态列宽')).toHaveValue(
    String(Math.round(initialStatusWidth + 60)),
  );
  await dialog.getByRole('button', { name: '紧凑', exact: true }).click();
  await expect(page.locator('[data-slot="table-container"]')).toHaveAttribute(
    'data-density',
    'compact',
  );
  await dialog.getByRole('button', { name: '将项目名称固定到左侧', exact: true }).click();
  await expect(page.locator('th[data-column="name"]')).toHaveAttribute('data-fixed', 'left');
  await expect(page.locator('th[data-column="name"]')).toHaveCSS('left', '100px');
  await dialog.getByRole('button', { name: '将项目名称固定到右侧', exact: true }).click();
  await expect(page.locator('th[data-column="name"]')).toHaveAttribute('data-fixed', 'right');
  await expect(
    dialog.getByRole('button', { name: '取消右侧固定项目名称', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: '恢复默认布局', exact: true }).click();
  await dialog.getByRole('button', { name: '完成', exact: true }).click();
  await expect(heads).toHaveText(['项目名称', '负责人', '所属团队', '状态', '最近更新']);
  await expect(page.locator('tbody tr[data-row-id]').first()).toHaveAttribute(
    'data-row-id',
    'PRJ-001',
  );
});

test('pinned columns never overlap on wide screens, never leak resizers through z-index, and resize right-pinned columns from left edge', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // 1. Pin 2 columns left on wide BasicTablePage (where total column width < 1440px)
  await page.getByRole('button', { name: '视图', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '视图设置' });
  await dialog.getByRole('button', { name: '将项目名称固定到左侧', exact: true }).click();
  await dialog.getByRole('button', { name: '将负责人固定到左侧', exact: true }).click();
  await dialog.getByRole('button', { name: '完成', exact: true }).click();

  // Verify exact non-overlapping geometry of select -> index -> name -> owner
  const rects = await page.evaluate(() => {
    const pick = (sel: string) => {
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    };
    return {
      select: pick('th[data-system-column="select"]'),
      index: pick('th[data-system-column="index"]'),
      name: pick('th[data-column="name"]'),
      owner: pick('th[data-column="owner"]'),
    };
  });
  expect(Math.abs(rects.select.right - rects.index.left)).toBeLessThan(1);
  expect(Math.abs(rects.index.right - rects.name.left)).toBeLessThan(1);
  expect(Math.abs(rects.name.right - rects.owner.left)).toBeLessThan(1);
  // Only the innermost left-fixed column ('owner') casts the edge shadow
  await expect(page.locator('th[data-column="name"]')).not.toHaveAttribute('data-fixed-edge');
  await expect(page.locator('th[data-column="owner"]')).toHaveAttribute('data-fixed-edge', 'left');

  // 2. On FixedTablePage, scroll horizontally so unpinned columns pass behind pinned 'id' header,
  // and verify elementFromPoint hits the pinned header (not a buried resizer) AND right-fixed column resizes leftward
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/fixed-table');
  const viewport = page.locator('[data-slot="table-container"]');
  await viewport.evaluate((el) => {
    el.scrollLeft = 220;
  });
  const hitPinnedHeader = await page.evaluate(() => {
    const th = document.querySelector('th[data-column="id"]')!;
    const box = th.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(hit && th.contains(hit));
  });
  expect(hitPinnedHeader).toBe(true);

  const actionsTh = page.locator('th[data-column="actions"]');
  const initialWidth = (await actionsTh.boundingBox())!.width;
  const actionsResizer = actionsTh.locator('[data-slot="column-resizer"]');
  const resizerBox = (await actionsResizer.boundingBox())!;
  // Resizer is on the LEFT edge of the right-fixed column
  const actionsBox = (await actionsTh.boundingBox())!;
  expect(Math.abs(resizerBox.x - actionsBox.x)).toBeLessThan(6);
  // Dragging leftward by 40px widens the right-fixed column by ~40px
  await page.mouse.move(resizerBox.x + resizerBox.width / 2, resizerBox.y + resizerBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    resizerBox.x + resizerBox.width / 2 - 40,
    resizerBox.y + resizerBox.height / 2,
    {
      steps: 5,
    },
  );
  await page.mouse.up();
  const nextWidth = (await actionsTh.boundingBox())!.width;
  expect(Math.round(nextWidth - initialWidth)).toBeGreaterThanOrEqual(35);
});

test('column tooltips, inline TableRowActions and explicit-width text expansion work in browser', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/components/grouped-table');
  const tooltipTrigger = page
    .locator('th[data-column="achievement"] [data-slot="column-tooltip-trigger"]')
    .first();
  await expect(tooltipTrigger).toBeVisible();
  await tooltipTrigger.hover();
  await expect(page.getByRole('tooltip')).toContainText('上半年累计完成额');

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/fixed-table');
  const firstAddressText = page
    .locator('tbody tr[data-row-id="ORD-001"] td[data-column="address"] span')
    .first();
  const addressBox = (await firstAddressText.boundingBox())!;
  expect(addressBox.width).toBeGreaterThan(260);
  await expect(page.getByRole('button', { name: 'ORD-001更多操作', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '复制编号 ORD-001', exact: true }).click();
  await expect(page.getByText('已复制订单编号 ORD-001')).toBeVisible();
});

test('Excel export preserves visible columns and long text cells across pages', async ({
  page,
}) => {
  const longId = '000123456789012345678';
  await page.evaluate((id) => {
    sessionStorage.setItem(
      'gvueter-lite:project-imports:admin',
      JSON.stringify([
        {
          id: 'XLSX-TEST',
          name: 'Export fixture',
          owner: id,
          department: 'QA',
          isActive: true,
          updatedAt: '2026-11-17',
        },
      ]),
    );
  }, longId);
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expectPage(page, 37, 1, 10);
  await page.getByRole('button', { name: /导出 CSV/ }).click();
  await page.getByRole('button', { name: 'Excel (.xlsx)' }).click();
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: /^全部筛选结果/ }).click();
  const file = await event;
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  const { readSheet } = await import('read-excel-file/node');
  const rows = await readSheet((await file.path())!);
  expect(rows).toHaveLength(38);
  expect(rows[0]).toEqual(['项目名称', '负责人', '所属团队', '状态', '最近更新']);
  expect(rows[1]?.[1]).toBe(longId);
});
