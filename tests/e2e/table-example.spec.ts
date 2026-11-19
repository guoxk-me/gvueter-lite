import { chooseOption } from './select-option.js';
import { expect, test, type Page } from '@playwright/test';

// AI modified: isolate table scenarios so one failed interaction cannot hide later coverage.
test.beforeEach(async ({ page }) => {
  await page.goto('/login?redirect=/examples/tables');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/examples\/tables$/);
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
async function preview(page: Page, state: string) {
  const select = page.getByLabel('展示状态', { exact: true });
  if (!(await select.isVisible())) await page.getByText('查看状态示例', { exact: true }).click();
  await chooseOption(page, select, state);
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
  for (const action of ['page', 'sort', 'size', 'search', 'reset', 'context'] as const) {
    await page.locator('tbody button[role="checkbox"]').first().check();
    if (action === 'page') await nextPage(page).click();
    if (action === 'sort') await page.getByRole('button', { name: /^最近更新/ }).click();
    if (action === 'size')
      await chooseOption(page, page.getByLabel('每页条数', { exact: true }), '20');
    if (action === 'search') await search(page, '客户服务平台');
    if (action === 'reset') await page.getByRole('button', { name: '重置', exact: true }).click();
    if (action === 'context') await preview(page, 'slow');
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

test('empty error retry and recovery remain distinct and keep filter drafts', async ({ page }) => {
  await preview(page, 'empty');
  await expectPage(page, 0, 1, 0);
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(previousPage(page)).toBeDisabled();
  await expect(nextPage(page)).toBeDisabled();
  await page.getByLabel('项目关键词', { exact: true }).fill('林安');
  await preview(page, 'error');
  await expect(
    page.getByRole('status').filter({ hasText: '列表加载失败，请重试。' }),
  ).toBeVisible();
  await expect(page.getByText('暂无结果', { exact: true })).toHaveCount(0);
  const pagination = page.locator('[data-slot="table-pagination"]');
  await expect(pagination).toContainText('分页信息暂不可用');
  await expect(pagination).not.toContainText('共 0 条');
  await expect(nextPage(page)).toBeDisabled();
  await expect(previousPage(page)).toBeDisabled();
  await expect(page.getByLabel('每页条数', { exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
  await expect(page.getByRole('alert').filter({ hasText: '加载未成功' })).toBeVisible();
  await expect(page.getByLabel('项目关键词', { exact: true })).toHaveValue('林安');
  await preview(page, 'normal');
  await expectPage(page, 36, 1, 10);
  await expect(page.getByRole('alert').filter({ hasText: '加载未成功' })).toHaveCount(0);
  await page.getByLabel('项目关键词', { exact: true }).press('Enter');
  await expectPage(page, 9, 1, 9);
});

test('slow queries disable duplicate refresh and rapid changes show the latest result', async ({
  page,
}) => {
  await preview(page, 'slow');
  await expect(page.getByText('正在加载列表…', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeDisabled();
  await expect(page.getByText('暂无结果', { exact: true })).toHaveCount(0);
  await preview(page, 'empty');
  await expectPage(page, 0, 1, 0);
  await preview(page, 'slow');
  await expect(page.getByText('正在加载列表…', { exact: true })).toBeVisible();
  await preview(page, 'normal');
  await expectPage(page, 36, 1, 10);
  await expect(page.getByText('PRJ-001', { exact: true })).toBeVisible();
  await preview(page, 'slow');
  await expectPage(page, 36, 1, 10);
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(page.getByText('正在刷新…', { exact: true })).toBeVisible();
  await expect(page.getByText('PRJ-001', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeDisabled();
  await expectPage(page, 36, 1, 10);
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
  test(`mobile ${width}px empty and error recovery stay centered after horizontal scrolling`, async ({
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
    await preview(page, 'error');
    const retry = page.getByRole('button', { name: '重试', exact: true });
    await retry.scrollIntoViewIfNeeded();
    await expect(retry).toBeInViewport();
    await expect(
      page.getByRole('status').filter({ hasText: '列表加载失败，请重试。' }),
    ).toBeInViewport();
    await retry.click();
    await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
    await preview(page, 'normal');
    await expectPage(page, 36, 1, 10);
  });
}

for (const width of [390, 1440]) {
  test(`loading at ${width}px preserves table geometry and refresh keeps current rows`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    // AI modified: measure after responsive control transitions, so resizing is not mistaken for a loading shift.
    await expect(page.getByRole('button', { name: /^项目名称/ })).toHaveCSS(
      'height',
      width < 768 ? '44px' : '32px',
    );
    await page.getByText('查看状态示例', { exact: true }).click();
    const viewport = page.locator('[data-slot="table-viewport"]');
    const before = await viewport.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      top: (element as HTMLElement).offsetTop,
    }));
    await preview(page, 'slow');
    await expect(viewport).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('[data-slot="table-skeleton-row"]')).toHaveCount(10);
    const pending = await viewport.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      top: (element as HTMLElement).offsetTop,
    }));
    expect(Math.abs(pending.height - before.height)).toBeLessThan(2);
    expect(Math.abs(pending.top - before.top)).toBeLessThan(1);
    await expectPage(page, 36, 1, 10);
    await expect(page.locator('[data-slot="table-skeleton-row"]')).toHaveCount(0);
    const loaded = await viewport.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      top: (element as HTMLElement).offsetTop,
    }));
    await page.getByRole('button', { name: '刷新', exact: true }).click();
    await expect(viewport).toHaveAttribute('aria-busy', 'true');
    const refreshing = await viewport.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      top: (element as HTMLElement).offsetTop,
    }));
    expect(refreshing).toEqual(loaded);
    await expect(page.locator('tbody button[role="checkbox"]')).toHaveCount(10);
    await expectPage(page, 36, 1, 10);
    expect(
      await viewport.evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        top: (element as HTMLElement).offsetTop,
      })),
    ).toEqual(loaded);
  });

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
    await page.getByRole('main').evaluate((element) => {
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

test('filter feedback appears only for drafts loading and failures', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const feedback = page.locator('[data-slot="table-filter-status"]');
  await expect(feedback).toBeHidden();
  const activeOnly = page.getByRole('switch');
  await activeOnly.check();
  await expect(feedback).toHaveText('条件已修改，查询后生效');
  await expectPage(page, 36, 1, 10);
  await activeOnly.uncheck();
  await expect(feedback).toBeHidden();
  await activeOnly.check();
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expectPage(page, 27, 1, 10);
  await expect(feedback).toBeHidden();
  await activeOnly.uncheck();
  await expect(feedback).toHaveText('条件已修改，查询后生效');
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expectPage(page, 27, 1, 10);
  await expect(feedback).toHaveText('条件已修改，查询后生效');
  await activeOnly.check();
  await expect(feedback).toBeHidden();
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expectPage(page, 36, 1, 10);
  await expect(feedback).toBeHidden();
  await preview(page, 'slow');
  await expectPage(page, 36, 1, 10);
  await page.getByLabel('项目关键词', { exact: true }).fill('PRJ-001');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(feedback).toHaveText('正在应用筛选…');
  await expect(page.getByRole('button', { name: '查询', exact: true })).toBeDisabled();
  await expectPage(page, 1, 1, 1);
  await expect(feedback).toBeHidden();
  await preview(page, 'error');
  await expect(feedback).toHaveText('查询未成功，请点击刷新重试');
  await search(page, 'PRJ-002');
  await expect(feedback).toHaveText('查询未成功，请点击刷新重试');
  await preview(page, 'normal');
  await expectPage(page, 1, 1, 1);
  await expect(page.getByText('PRJ-002', { exact: true })).toBeVisible();
  await expect(feedback).toBeHidden();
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
