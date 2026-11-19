import { chooseOption } from './select-option.js';
import { expect, test, type Page } from '@playwright/test';

const scenes = [
  ['tree-table', '树形表格', '部门关键词'],
  ['grouped-table', '多级表头', '团队关键词'],
  ['fixed-table', '固定列与表头', '订单关键词'],
  ['expandable-table', '展开行表格', '订单关键词'],
] as const;
// AI modified: exercise each independent page and its boundary behavior, not only successful rendering.
test.beforeEach(async ({ page }) => {
  await page.goto('/login?redirect=/examples/tree-table');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/examples\/tree-table$/);
  await ready(page);
});
async function ready(page: Page) {
  await expect(page.locator('tbody tr[data-row-id]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
}
async function openScene(page: Page, path: string) {
  await page.goto(`/examples/${path}`);
  await ready(page);
}
async function preview(page: Page, state: string) {
  const select = page.getByLabel('展示状态', { exact: true });
  if (!(await select.isVisible())) await page.getByText('查看状态示例', { exact: true }).click();
  await chooseOption(page, select, state);
}
async function search(page: Page, label: string, keyword: string) {
  await page.getByLabel(label, { exact: true }).fill(keyword);
  await page.getByLabel(label, { exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: '查询', exact: true })).toBeEnabled();
}
const rows = (page: Page) => page.locator('tbody tr[data-row-id]');
const detail = (page: Page, id = 'ORD-001') =>
  page.getByRole('region', { name: `${id}明细`, exact: true });

// AI modified: visibility alone misses sticky overlays; hit-test the actual text and controls at their painted positions.
async function expectPaginationUncovered(page: Page) {
  const footer = page.locator('[data-slot="table-pagination"]');
  await footer.scrollIntoViewIfNeeded();
  const covered = await footer.evaluate((element) =>
    [...element.querySelectorAll('[role="status"], select, button')].map((control) => {
      const box = control.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      // Disabled buttons intentionally ignore pointer hits; the hit must still stay within the footer.
      return {
        text: control.textContent,
        isUncovered: Boolean(
          hit && (control.matches(':disabled') ? element.contains(hit) : control.contains(hit)),
        ),
      };
    }),
  );
  expect(
    covered.every((control) => control.isUncovered),
    JSON.stringify(covered),
  ).toBe(true);
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 568 },
  { width: 844, height: 390 },
]) {
  test(`fixed header never covers pagination at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openScene(page, 'fixed-table');
    await expectPaginationUncovered(page);
    const scroll = page.getByRole('region', { name: '固定列订单表格滚动区域', exact: true });
    await scroll.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
      element.scrollTop = 300;
    });
    await expectPaginationUncovered(page);
    for (const size of ['50', '10']) {
      await chooseOption(page, page.getByLabel('每页条数'), size);
      await ready(page);
      await expectPaginationUncovered(page);
    }
    await page.getByRole('button', { name: '下一页', exact: true }).click();
    await ready(page);
    await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-011');
    await expectPaginationUncovered(page);
    await page.getByRole('button', { name: '上一页', exact: true }).click();
    await ready(page);
    await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-001');
    await expectPaginationUncovered(page);
  });
}

for (const [path, title, label] of scenes) {
  test(`${title} replays list loading repeatedly and restores normal without applying draft filters`, async ({
    page,
  }) => {
    await openScene(page, path);
    const keyword = path === 'tree-table' ? '团队' : path === 'grouped-table' ? '华东' : '远山';
    await search(page, label, keyword);
    await ready(page);
    const count = await rows(page).count();
    await page.getByLabel(label, { exact: true }).fill('未提交草稿');
    for (let cycle = 0; cycle < 2; cycle++) {
      await preview(page, 'slow');
      await expect(page.locator('[data-slot="table-skeleton-row"]').first()).toBeVisible();
      await expect(rows(page)).toHaveCount(0);
      await ready(page);
      await expect(rows(page)).toHaveCount(count);
      await page.getByRole('button', { name: '恢复正常列表', exact: true }).last().click();
      await ready(page);
      await expect(page.getByLabel(label, { exact: true })).toHaveValue('未提交草稿');
      await expect(
        page.getByRole('button', { name: '恢复正常列表', exact: true }).last(),
      ).toBeDisabled();
    }
    await preview(page, 'slow');
    await expect(page.locator('[data-slot="table-skeleton-row"]').first()).toBeVisible();
    await ready(page);
    await page.getByRole('button', { name: '重新演示列表', exact: true }).click();
    await expect(page.locator('[data-slot="table-skeleton-row"]').first()).toBeVisible();
    await preview(page, 'empty');
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(rows(page)).toHaveCount(0);
    await page.getByRole('button', { name: '恢复正常列表', exact: true }).last().click();
    await ready(page);
    await expect(rows(page)).toHaveCount(count);
    await preview(page, 'error');
    await expect(page.getByText('列表加载失败，请重试。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '重新演示列表', exact: true }).click();
    await expect(page.getByText('列表加载失败，请重试。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '恢复正常列表', exact: true }).last().click();
    await ready(page);
    await expect(rows(page)).toHaveCount(count);
    await expect(page.locator('[data-slot="example-preview-trigger"]')).not.toContainText('列表：');
    await expect(page.getByLabel(label, { exact: true })).toHaveValue('未提交草稿');
  });
}

test('sortable headers expose stable icons, current state and the next keyboard action', async ({
  page,
}) => {
  await openScene(page, 'grouped-table');
  const heading = page.locator('th[data-column="q1Actual"]');
  const button = heading.getByRole('button');
  await expect(heading).toHaveAttribute('aria-sort', 'none');
  await expect(button).toHaveAccessibleName('一季度完成，点击升序');
  await expect(button.locator('[data-slot="sort-indicator"]')).toBeVisible();
  const initialWidth = (await button.boundingBox())!.width;
  await button.focus();
  for (const [key, state, next] of [
    ['Enter', 'ascending', '点击降序'],
    ['Space', 'descending', '取消排序'],
    ['Enter', 'none', '点击升序'],
  ]) {
    await page.keyboard.press(key!);
    await ready(page);
    await expect(heading).toHaveAttribute('aria-sort', state!);
    await expect(button).toHaveAccessibleName(`一季度完成，${next}`);
    await expect(button).toBeFocused();
    expect(Math.abs((await button.boundingBox())!.width - initialWidth)).toBeLessThan(1);
  }
  await expect(page.locator('th[data-column="halfYear"] button')).toHaveCount(0);
  await expect(page.locator('th[data-column="name"] [data-slot="sort-indicator"]')).toHaveCount(0);
});

for (const width of [320, 390, 1280]) {
  test(`grouped metrics keep their team identity readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openScene(page, 'grouped-table');
    const scroll = page.getByRole('region', { name: '季度业绩表格滚动区域', exact: true });
    await scroll.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await expect(page.getByText('单位：万元', { exact: true })).toBeVisible();
    const identity = rows(page).first().locator('[data-column="name"]');
    await expect(identity).toHaveCSS('position', 'sticky');
    await expect(identity).toContainText('华东业务 1 组');
    const box = (await identity.boundingBox())!;
    const viewport = (await scroll.boundingBox())!;
    expect(Math.abs(box.x - viewport.x)).toBeLessThan(2);
    expect(viewport.width - box.width).toBeGreaterThanOrEqual(130);
    const sort = page.getByRole('button', { name: /^二季度完成/ });
    await sort.focus();
    await page.keyboard.press('Shift+Tab');
    const previousSort = page.getByRole('button', { name: /^二季度目标/ });
    await expect(previousSort).toBeFocused();
    await expect
      .poll(
        () =>
          previousSort.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            return element.contains(hit)
              ? 'visible'
              : JSON.stringify({
                  bounds: { x: box.x, y: box.y, width: box.width, height: box.height },
                  coveringElement: hit?.outerHTML.slice(0, 400),
                });
          }),
        { timeout: 3000 },
      )
      .toBe('visible');
    await sort.click();
    await ready(page);
    await expect(identity).toContainText('华东业务 1 组');
    await page.getByRole('button', { name: '下一页', exact: true }).click();
    await ready(page);
    await expect(identity).toContainText('华北业务 3 组');
    await search(page, '团队关键词', '华南');
    await ready(page);
    await expect(identity).toContainText('华南业务 1 组');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('tree search identifies real matches while draft, ancestors and included descendants remain distinct', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  for (const keyword of ['前端', ' FRONTEND ', '周宁']) {
    await search(page, '部门关键词', keyword);
    await ready(page);
    await expect(page.locator('[data-slot="tree-search-match"]')).toHaveCount(1);
    await expect(
      page.locator('[data-row-id="frontend"] [data-slot="tree-search-match"]'),
    ).toHaveText('匹配');
    await expect(page.locator('[data-row-id="tech"] [data-slot="tree-search-match"]')).toHaveCount(
      0,
    );
  }
  await page.getByLabel('部门关键词', { exact: true }).fill('未提交');
  await expect(page.locator('[data-row-id="frontend"] [data-slot="tree-search-match"]')).toHaveText(
    '匹配',
  );
  await search(page, '部门关键词', '研发部');
  await ready(page);
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator('[data-slot="tree-search-match"]')).toHaveCount(1);
  await expect(
    page.locator('[data-row-id="engineering"] [data-slot="tree-search-match"]'),
  ).toHaveText('匹配');
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await ready(page);
  await expect(page.locator('[data-slot="tree-search-match"]')).toHaveCount(0);
  await search(page, '部门关键词', '不存在');
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(page.locator('[data-slot="tree-search-match"]')).toHaveCount(0);
});

// AI modified: always-visible filters may require scrolling; rows and actions must remain reachable.
for (const width of [320, 390]) {
  test(`all scenes at ${width}px scroll to unobscured data and keep demo controls accessible`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const [path] of scenes) {
      await openScene(page, path);
      await expect(page.getByLabel('展示状态', { exact: true })).toBeHidden();
      // AI modified: move the row away from the sticky footer; native visibility alone ignores overlays.
      await rows(page)
        .first()
        .evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
      const firstRow = await rows(page).first().boundingBox();
      const pagination = page.locator('[data-slot="table-pagination"]');
      const bottom = (await pagination.count()) ? (await pagination.boundingBox())!.y : 844;
      expect(firstRow!.y + firstRow!.height).toBeLessThanOrEqual(bottom);
      const button = page.getByRole('button', { name: '查询', exact: true });
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.getByText('查看状态示例', { exact: true }).click();
      await expect(page.getByLabel('展示状态', { exact: true })).toBeVisible();
      if (path === 'expandable-table') {
        await expect(page.getByLabel('明细状态', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: '重新演示明细' })).toBeVisible();
      }
      await page.getByText('查看状态示例', { exact: true }).click();
      await expect(page.getByLabel('展示状态', { exact: true })).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  });
}

test('plain cells stay out of Tab order while clipped text supports keyboard, touch and Escape', async ({
  page,
}) => {
  await openScene(page, 'fixed-table');
  const first = rows(page).first();
  await expect(first.locator('td[data-column="id"] button')).toHaveCount(0);
  await expect(first.locator('td[data-column="owner"] button')).toHaveCount(0);
  await expect(page.locator('tbody span[tabindex="0"]')).toHaveCount(0);
  const sort = page.locator('thead').getByRole('button', { name: /^创建日期/ });
  await sort.focus();
  await page.keyboard.press('Tab');
  const remark = first.getByRole('button', { name: /^备注：/ });
  await expect(remark).toBeFocused();
  await expect(remark).toHaveAttribute('aria-expanded', 'false');
  await remark.press('Enter');
  await expect(remark).toHaveAttribute('aria-expanded', 'true');
  expect(await remark.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  );
  await remark.press('Escape');
  await expect(remark).toHaveAttribute('aria-expanded', 'false');
  await expect(remark).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '查看 ORD-001', exact: true })).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await remark.click();
  await expect(remark).toHaveAttribute('aria-expanded', 'true');
  expect((await remark.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await remark.click();
  await expect(remark).toHaveAttribute('aria-expanded', 'false');
  await search(page, '订单关键词', 'ORD-002');
  await ready(page);
  await expect(rows(page).first().locator('[data-column="remark"]')).toHaveText('—');
  await expect(
    rows(page)
      .first()
      .getByRole('button', { name: /^备注：/ }),
  ).toHaveCount(0);
});

test('horizontal scrolling is discoverable and keyboard accessible in grouped tables', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScene(page, 'grouped-table');
  await expect(page.getByText('左右滚动查看更多列', { exact: true })).toBeVisible();
  const viewport = page.getByRole('region', { name: '季度业绩表格滚动区域', exact: true });
  await viewport.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await expect(page.locator('th[data-column="q1"]')).toHaveCSS('border-right-width', '1px');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.getByText('左右滚动查看更多列', { exact: true })).toBeHidden();
});

test('tree branch hints follow hidden descendants without changing independent selection', async ({
  page,
}) => {
  const expandAll = page.getByRole('button', { name: '展开全部', exact: true });
  const collapseAll = page.getByRole('button', { name: '收起全部', exact: true });
  await expect(collapseAll).toBeDisabled();
  await expandAll.click();
  await expect(expandAll).toBeDisabled();
  await page.getByRole('checkbox', { name: '选择 前端团队', exact: true }).check();
  await page.getByRole('checkbox', { name: '选择 后端团队', exact: true }).check();
  await page.getByRole('button', { name: '收起 研发部', exact: true }).click();
  await expect(page.locator('[data-row-id="engineering"]')).toContainText('含 2 个已选');
  await expect(page.locator('[data-row-id="tech"]')).not.toContainText('含 2 个已选');
  await page.getByRole('button', { name: '收起 技术中心', exact: true }).click();
  await expect(page.locator('[data-row-id="tech"]')).toContainText('含 2 个已选');
  await expect(
    page.getByRole('checkbox', { name: '选择 技术中心', exact: true }),
  ).not.toBeChecked();
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await ready(page);
  await expect(page.locator('[data-row-id="tech"]')).toContainText('含 2 个已选');
  await page.getByRole('button', { name: '取消选择', exact: true }).click();
  await expect(page.locator('[data-slot="hidden-selection"]')).toHaveCount(0);
  await expandAll.click();
  await page.getByRole('checkbox', { name: '选择全部节点', exact: true }).check();
  await collapseAll.click();
  await expect(collapseAll).toBeDisabled();
  await expect(page.locator('[data-row-id="tech"]')).toContainText('含 4 个已选');
  await expect(page.locator('[data-row-id="operations"]')).toContainText('含 1 个已选');
  await search(page, '部门关键词', '叶林');
  await ready(page);
  await expect(expandAll).toBeDisabled();
  await expect(collapseAll).toBeDisabled();
  await expect(page.locator('[data-slot="hidden-selection"]')).toHaveCount(0);
  await preview(page, 'empty');
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(expandAll).toBeDisabled();
  await expect(collapseAll).toBeDisabled();
});

test('reentering and restarting detail demos consistently resets each expanded order', async ({
  page,
}) => {
  await openScene(page, 'expandable-table');
  await expect(page.getByRole('button', { name: '收起全部', exact: true })).toBeDisabled();
  await page.getByText('查看状态示例', { exact: true }).click();
  const state = page.getByLabel('明细状态', { exact: true });
  await chooseOption(page, state, '首次失败，可重试');
  await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
  await page.getByRole('button', { name: '展开 ORD-002 明细', exact: true }).click();
  for (const id of ['ORD-001', 'ORD-002']) {
    await expect(detail(page, id).getByRole('alert')).toHaveText('明细加载失败，请重试。');
    await detail(page, id).getByRole('button', { name: '重试明细', exact: true }).click();
    await expect(detail(page, id)).toContainText('标准服务包');
  }
  await chooseOption(page, state, 'normal');
  await expect(detail(page)).toContainText('标准服务包');
  await chooseOption(page, state, '首次失败，可重试');
  await expect(detail(page).getByRole('alert')).toHaveText('明细加载失败，请重试。');
  await detail(page).getByRole('button', { name: '重试明细', exact: true }).click();
  await expect(detail(page)).toContainText('标准服务包');
  await page.getByRole('button', { name: '重新演示明细', exact: true }).click();
  await expect(detail(page).getByRole('alert')).toHaveText('明细加载失败，请重试。');
  await expect(detail(page, 'ORD-002').getByRole('alert')).toHaveText('明细加载失败，请重试。');
  await page.getByText('查看状态示例', { exact: true }).click();
  await expect(page.locator('[data-slot="example-preview-trigger"]')).toContainText(
    '明细：首次失败，可重试',
  );
  await page.getByRole('button', { name: '收起全部', exact: true }).click();
  await expect(page.getByRole('button', { name: '收起全部', exact: true })).toBeDisabled();
  await expect(rows(page)).toHaveCount(10);
});

test('restarting slow details cancels the previous run and never revives stale content', async ({
  page,
}) => {
  await openScene(page, 'expandable-table');
  await page.getByText('查看状态示例', { exact: true }).click();
  const state = page.getByLabel('明细状态', { exact: true });
  await chooseOption(page, state, 'slow');
  await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
  await expect(detail(page)).toContainText('正在加载明细…');
  await page.getByRole('button', { name: '重新演示明细', exact: true }).click();
  await expect(detail(page)).toContainText('正在加载明细…');
  await chooseOption(page, state, 'empty');
  await expect(detail(page)).toContainText('暂无商品明细');
  await page.waitForTimeout(1500);
  await expect(detail(page)).toContainText('暂无商品明细');
  await chooseOption(page, state, 'normal');
  await expect(detail(page)).toContainText('1,280.00');
  await page.getByRole('button', { name: '收起 ORD-001 明细', exact: true }).click();
  await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
  await expect(detail(page)).toContainText('1,280.00');
});

for (const path of ['fixed-table', 'expandable-table']) {
  test(`${path} uses consistent amount precision and status labels without changing numeric sorting`, async ({
    page,
  }) => {
    await openScene(page, path);
    await expect(rows(page).first().locator('[data-column="amount"]')).toHaveText('1,280.00');
    await expect(rows(page).first().locator('[data-slot="badge"]')).toHaveText('待发货');
    await expect(rows(page).nth(1).locator('[data-slot="badge"]')).toHaveText('已完成');
    if (path === 'fixed-table') {
      await page.getByRole('button', { name: '查看 ORD-001', exact: true }).click();
      await expect(page.getByRole('dialog')).toContainText('¥ 1,280.00');
      await page.keyboard.press('Escape');
    } else {
      await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
      await expect(detail(page)).toContainText('¥ 1,280.00');
    }
    const sort = page.getByRole('button', { name: /^金额/ });
    await sort.click();
    await ready(page);
    await expect(rows(page).first().locator('[data-column="amount"]')).toHaveText('1,280.00');
    await sort.click();
    await ready(page);
    await expect(rows(page).first().locator('[data-column="amount"]')).toHaveText('12,130.00');
    await sort.click();
    await ready(page);
    await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-001');
  });
}

test('independent menu entries open their own pages, breadcrumbs, tabs and searchable destinations', async ({
  page,
}) => {
  const nav = page.getByRole('navigation', { name: '主导航', exact: true });
  for (const [path, title] of scenes) {
    await nav.getByRole('link', { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/examples/${path}$`));
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await ready(page);
    await expect(
      page
        .getByRole('navigation', { name: '已打开的页面' })
        .getByRole('link', { name: title, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  await page.getByRole('combobox', { name: '菜单名称' }).fill('多级表头');
  await page.getByRole('combobox', { name: '菜单名称' }).press('Enter');
  await expect(page).toHaveURL(/grouped-table$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: '多级表头', exact: true })).toBeVisible();
});

test('mobile navigation exposes every new table menu without a page-internal tab switch', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [path, title] of scenes) {
    await page.getByRole('button', { name: '打开导航菜单', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: '导航菜单', exact: true });
    await drawer.getByRole('link', { name: title, exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/examples/${path}$`));
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await ready(page);
  }
});

test('tree expands by level and all, preserves hidden selections and excludes archived nodes', async ({
  page,
}) => {
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByRole('button', { name: '展开 行政办公室', exact: true })).toHaveCount(0);
  const tech = page.getByRole('button', { name: '展开 技术中心', exact: true });
  await tech.focus();
  await tech.press('Enter');
  await expect(rows(page)).toHaveCount(5);
  await page.getByRole('button', { name: '展开 研发部', exact: true }).click();
  await expect(rows(page)).toHaveCount(7);
  await page.getByRole('checkbox', { name: '选择 技术中心', exact: true }).check();
  await expect(
    page.getByRole('checkbox', { name: '选择 前端团队', exact: true }),
  ).not.toBeChecked();
  await page.getByRole('checkbox', { name: '选择 技术中心', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: '选择 前端团队', exact: true }).check();
  await expect(
    page.getByRole('checkbox', { name: '选择 技术中心', exact: true }),
  ).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: '选择全部节点', exact: true })).toHaveAttribute(
    'aria-checked',
    'mixed',
  );
  await page.getByRole('button', { name: '收起 技术中心', exact: true }).click();
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByText('共 9 个节点 · 已选 1 个', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '展开全部', exact: true }).click();
  await expect(rows(page)).toHaveCount(9);
  await expect(page.getByRole('checkbox', { name: '选择 前端团队', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: '选择 历史项目组', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: '选择全部节点', exact: true }).check();
  await expect(page.getByText('共 9 个节点 · 已选 8 个', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '收起全部', exact: true }).click();
  await page.getByRole('checkbox', { name: '选择全部节点', exact: true }).uncheck();
  await expect(page.getByText('共 9 个节点 · 已选 0 个', { exact: true })).toBeVisible();
});

test('tree search reveals ancestor paths, sibling sorting preserves hierarchy and reset clears selection', async ({
  page,
}) => {
  await search(page, '部门关键词', '  FRONTEND  ');
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page)).toHaveText([/技术中心/, /研发部/, /前端团队/]);
  await expect(page.getByText('后端团队', { exact: true })).toHaveCount(0);
  await page.getByRole('checkbox', { name: '选择 前端团队', exact: true }).check();
  await page.getByRole('button', { name: '收起 技术中心', exact: true }).click();
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await ready(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(
    page.getByText('匹配 1 个 · 展示 3 个节点 · 已选 1 个', { exact: true }),
  ).toBeVisible();
  await search(page, '部门关键词', '  FRONTEND  ');
  await expect(rows(page)).toHaveCount(3);
  await expect(
    page.getByText('匹配 1 个 · 展示 3 个节点 · 已选 0 个', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await ready(page);
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByText('共 9 个节点 · 已选 0 个', { exact: true })).toBeVisible();
  const sort = page.getByRole('button', { name: /^部门名称/ });
  for (const direction of ['ascending', 'descending', 'none']) {
    await sort.click();
    await ready(page);
    await expect(page.locator('th[data-column="name"]')).toHaveAttribute('aria-sort', direction);
    await page.getByRole('button', { name: '展开全部', exact: true }).click();
    const hierarchy = await rows(page).evaluateAll((elements) =>
      elements.map((element) => ({
        id: element.getAttribute('data-row-id'),
        depth: Number(element.getAttribute('data-depth')),
      })),
    );
    const engineering = hierarchy.findIndex((row) => row.id === 'engineering');
    expect(
      hierarchy
        .slice(engineering + 1, engineering + 3)
        .map((row) => row.id)
        .sort(),
    ).toEqual(['backend', 'frontend']);
    expect(hierarchy[engineering]?.depth).toBe(1);
  }
});

test('grouped headers have correct spans, numeric sorting cycles and paging/filtering stay coherent', async ({
  page,
}) => {
  await openScene(page, 'grouped-table');
  await expect(page.locator('thead tr')).toHaveCount(3);
  await expect(page.locator('th[data-column="name"]')).toHaveAttribute('rowspan', '3');
  await expect(page.locator('th[data-column="halfYear"]')).toHaveAttribute('colspan', '5');
  await expect(page.locator('th[data-column="q1"]')).toHaveAttribute('colspan', '2');
  await expect(page.locator('th[data-column="total"]')).toHaveAttribute('rowspan', '2');
  await expect(rows(page).first().locator('td')).toHaveCount(10);
  await expect(rows(page).first().locator('[data-column="achievement"]')).toHaveText('77.3%');
  await expect(rows(page).first().locator('[data-column="gap"]')).toHaveText('还差 50');
  const sort = page.getByRole('button', { name: /^一季度完成/ });
  for (const [direction, first] of [
    ['ascending', '80'],
    ['descending', '275'],
    ['none', '80'],
  ] as const) {
    await sort.click();
    await ready(page);
    await expect(page.locator('th[data-column="q1Actual"]')).toHaveAttribute(
      'aria-sort',
      direction,
    );
    await expect(rows(page).first().locator('[data-column="q1Actual"]')).toHaveText(first);
  }
  await page.getByRole('button', { name: '下一页', exact: true }).click();
  await ready(page);
  await expect(rows(page)).toHaveCount(6);
  await expect(page.getByRole('button', { name: '下一页', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '上一页', exact: true }).click();
  await ready(page);
  await expect(rows(page)).toHaveCount(10);
  await chooseOption(page, page.getByLabel('每页条数'), '20');
  await ready(page);
  await expect(rows(page)).toHaveCount(16);
  await search(page, '团队关键词', '华东');
  await ready(page);
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator('thead tr')).toHaveCount(3);
});

test('fixed table pins both sides and header, exposes operations and resets vertical scroll when paging', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openScene(page, 'fixed-table');
  const viewport = page.getByRole('region', { name: '固定列订单表格滚动区域' });
  await viewport.evaluate((element) => {
    element.scrollLeft = 600;
    element.scrollTop = 250;
  });
  await expect
    .poll(async () => viewport.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(100);
  const rects = await viewport.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const header = element.querySelector('thead')!.getBoundingClientRect();
    const left = element.querySelector('th[data-fixed="left"]')!.getBoundingClientRect();
    const right = element.querySelector('th[data-fixed="right"]')!.getBoundingClientRect();
    return {
      headerTop: header.top - box.top,
      left: left.left - box.left,
      right: right.right - box.right,
    };
  });
  expect(Math.abs(rects.headerTop)).toBeLessThan(2);
  expect(Math.abs(rects.left)).toBeLessThan(2);
  expect(Math.abs(rects.right)).toBeLessThan(2);
  await viewport.evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.getByRole('button', { name: '查看 ORD-001', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('远山科技 1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '查看 ORD-001', exact: true })).toBeFocused();
  await viewport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.getByRole('button', { name: '下一页', exact: true }).click();
  await ready(page);
  await expect(rows(page)).toHaveCount(12);
  await expect.poll(async () => viewport.evaluate((element) => element.scrollTop)).toBe(0);
  await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-021');
  await page.getByRole('button', { name: '上一页', exact: true }).click();
  await ready(page);
  await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-001');
});

test('expanded details are independent, retained on refresh and cleared by query changes', async ({
  page,
}) => {
  await openScene(page, 'expandable-table');
  await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
  await page.getByRole('button', { name: '展开 ORD-002 明细', exact: true }).click();
  await expect(detail(page)).toContainText('标准服务包');
  await expect(detail(page, 'ORD-002')).toContainText('1,630');
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await ready(page);
  await expect(page.locator('[data-slot="table-detail-row"]')).toHaveCount(2);
  await page.getByRole('button', { name: '收起 ORD-001 明细', exact: true }).click();
  await expect(detail(page)).toHaveCount(0);
  await expect(detail(page, 'ORD-002')).toBeVisible();
  await page.getByRole('button', { name: /^金额/ }).click();
  await ready(page);
  await expect(page.locator('[data-slot="table-detail-row"]')).toHaveCount(0);
  await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
  await page.getByRole('button', { name: '下一页', exact: true }).click();
  await ready(page);
  await expect(page.locator('[data-slot="table-detail-row"]')).toHaveCount(0);
  await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-011');
  await search(page, '订单关键词', 'ORD-002');
  await ready(page);
  await page.getByRole('button', { name: '展开 ORD-002 明细', exact: true }).click();
  await expect(detail(page, 'ORD-002')).toContainText('标准服务包');
  await page.getByRole('button', { name: '收起全部', exact: true }).click();
  await expect(page.locator('[data-slot="table-detail-row"]')).toHaveCount(0);
});

test('detail empty error retry and cancelled slow reads never replace the parent list', async ({
  page,
}) => {
  await openScene(page, 'expandable-table');
  await page.getByText('查看状态示例', { exact: true }).click();
  await chooseOption(page, page.getByLabel('明细状态', { exact: true }), 'empty');
  await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
  await expect(detail(page)).toContainText('暂无商品明细');
  await chooseOption(page, page.getByLabel('明细状态', { exact: true }), '首次失败，可重试');
  await expect(detail(page).getByRole('alert')).toHaveText('明细加载失败，请重试。');
  await expect(rows(page)).toHaveCount(10);
  await detail(page).getByRole('button', { name: '重试明细', exact: true }).click();
  await expect(detail(page)).toContainText('标准服务包');
  await chooseOption(page, page.getByLabel('明细状态', { exact: true }), 'slow');
  await expect(detail(page)).toContainText('正在加载明细…');
  await page.getByRole('button', { name: '收起 ORD-001 明细', exact: true }).click();
  await chooseOption(page, page.getByLabel('明细状态', { exact: true }), 'normal');
  await page.getByRole('button', { name: '展开 ORD-002 明细', exact: true }).click();
  await expect(detail(page, 'ORD-002')).toContainText('1,630');
  await page.waitForTimeout(1500);
  await expect(detail(page)).toHaveCount(0);
  await expect(detail(page, 'ORD-002')).toContainText('1,630');
});

for (const [path, title, label] of scenes) {
  test(`${title} handles no matches, empty data, initial failure, retry, slow loading and cancellation`, async ({
    page,
  }) => {
    await openScene(page, path);
    await search(page, label, 'no-matching-record');
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '重置筛选', exact: true }).click();
    await ready(page);
    await preview(page, 'empty');
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await preview(page, 'error');
    await expect(page.getByText('列表加载失败，请重试。', { exact: true })).toBeVisible();
    await expect(
      page.getByText(path === 'tree-table' ? '节点数量暂不可用' : '分页信息暂不可用', {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole('button', { name: '重试', exact: true }).click();
    await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeEnabled();
    await expect(page.getByText('列表加载失败，请重试。', { exact: true })).toBeVisible();
    await preview(page, 'normal');
    await ready(page);
    await preview(page, 'slow');
    await expect(page.locator('[data-slot="table-skeleton-row"]').first()).toBeVisible();
    await expect(page.getByRole('button', { name: '刷新', exact: true })).toBeDisabled();
    await preview(page, 'empty');
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(rows(page)).toHaveCount(0);
    await preview(page, 'normal');
    await ready(page);
  });
  for (const width of [320, 390]) {
    test(`${title} at ${width}px remains scrollable and operable without page overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await openScene(page, path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const viewport = page.locator('[data-slot="table-container"]');
      await viewport.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
      });
      expect(await viewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
      if (path === 'fixed-table') {
        await expect(page.locator('th[data-fixed="left"]')).toHaveCSS('position', 'static');
        await page.getByRole('button', { name: '查看 ORD-001', exact: true }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
      } else if (path === 'expandable-table') {
        await viewport.evaluate((element) => {
          element.scrollLeft = 0;
        });
        const expand = page.getByRole('button', { name: '展开 ORD-001 明细', exact: true });
        const target = await expand.boundingBox();
        expect(target!.width).toBeGreaterThanOrEqual(43.99);
        expect(target!.height).toBeGreaterThanOrEqual(43.99);
        await expand.click();
        await expect(detail(page)).toContainText('标准服务包');
        await viewport.evaluate((element) => {
          element.scrollLeft = element.scrollWidth;
        });
        const bounds = await detail(page).boundingBox();
        const container = await viewport.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(container!.x - 1);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(container!.x + container!.width + 1);
      } else if (path === 'tree-table') {
        await viewport.evaluate((element) => {
          element.scrollLeft = 0;
        });
        await page.getByRole('button', { name: '展开 技术中心', exact: true }).click();
        await page.getByRole('button', { name: '展开 研发部', exact: true }).click();
        const heights = await rows(page).evaluateAll((elements) =>
          elements.map((element) => element.getBoundingClientRect().height),
        );
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
        const target = await page
          .getByRole('button', { name: '收起 研发部', exact: true })
          .boundingBox();
        expect(target!.width).toBeGreaterThanOrEqual(43.99);
        expect(target!.height).toBeGreaterThanOrEqual(43.99);
        await page.getByRole('checkbox', { name: '选择 前端团队', exact: true }).check();
        await expect(page.getByText('共 9 个节点 · 已选 1 个', { exact: true })).toBeVisible();
        await page.getByRole('button', { name: '收起 技术中心', exact: true }).click();
        const hint = page.locator('[data-row-id="tech"] [data-slot="hidden-selection"]');
        await expect(hint).toHaveText('含 1 个已选');
        const hintBox = (await hint.boundingBox())!;
        const viewportBox = (await viewport.boundingBox())!;
        expect(hintBox.x).toBeGreaterThanOrEqual(viewportBox.x);
        expect(hintBox.x + hintBox.width).toBeLessThanOrEqual(viewportBox.x + viewportBox.width);
      } else {
        await page.getByRole('button', { name: /^二季度完成/ }).click();
        await ready(page);
        await expect(page.locator('th[data-column="q2Actual"]')).toHaveAttribute(
          'aria-sort',
          'ascending',
        );
      }
      await search(page, label, 'no-match');
      const empty = page.locator('[data-slot="table-state"]');
      await expect(empty).toContainText('暂无结果');
      const box = await empty.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await page.getByRole('button', { name: '重置筛选', exact: true }).click();
      await ready(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    });
  }
}

// AI modified: recovery must exercise both outcomes, preserve drafts/sorting and give keyboard users a stable destination.
for (const [path, title, label] of scenes) {
  test(`${title} recovers first-failure demos and retains retry focus for persistent failures`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openScene(page, path);
    await search(
      page,
      label,
      path === 'tree-table' ? '团队' : path === 'grouped-table' ? '华东' : '远山',
    );
    await ready(page);
    const heading = page.locator('th[aria-sort]').first();
    await heading.getByRole('button').click();
    await ready(page);
    const firstId = await rows(page).first().getAttribute('data-row-id');
    const count = await rows(page).count();
    await page.getByLabel(label, { exact: true }).fill('尚未提交');
    for (let run = 0; run < 2; run++) {
      await preview(page, 'retryable');
      await expect(page.getByRole('button', { name: '重试', exact: true })).toBeVisible();
      await page.locator('[data-slot="example-preview-trigger"]').click();
      await page.getByRole('button', { name: '重试', exact: true }).press('Enter');
      await ready(page);
      await expect(page.locator('[data-slot="table-viewport"]')).toBeFocused();
      await expect(rows(page)).toHaveCount(count);
      await expect(rows(page).first()).toHaveAttribute('data-row-id', firstId!);
      await expect(heading).toHaveAttribute('aria-sort', 'ascending');
      await expect(page.getByLabel(label, { exact: true })).toHaveValue('尚未提交');
      await page.getByRole('button', { name: '刷新', exact: true }).click();
      await ready(page);
      await preview(page, 'normal');
      await ready(page);
    }
    await preview(page, 'error');
    await expect(page.getByText('持续失败演示，重试仍会失败。')).toBeVisible();
    await page.locator('[data-slot="example-preview-trigger"]').click();
    const retry = page.getByRole('button', { name: '重试', exact: true });
    for (let attempt = 0; attempt < 2; attempt++) {
      await retry.press('Enter');
      await expect(retry).toBeEnabled();
      await expect(retry).toBeFocused();
    }
    await page.getByRole('button', { name: '恢复正常列表', exact: true }).click();
    await ready(page);
    await expect(page.locator('[data-slot="table-viewport"]')).toBeFocused();
    await expect(page.getByLabel(label, { exact: true })).toHaveValue('尚未提交');
    await expect(page.locator('[data-slot="example-preview-trigger"]')).not.toContainText('列表：');
  });
}

test('retry does not steal moved focus, no-match recovery stays focusable, and replay resets first failure', async ({
  page,
}) => {
  await openScene(page, 'grouped-table');
  await search(page, '团队关键词', '不存在');
  await preview(page, 'retryable');
  await page.getByRole('button', { name: '重试', exact: true }).press('Enter');
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(page.locator('[data-slot="table-viewport"]')).toBeFocused();
  await page.getByRole('button', { name: '重新演示列表', exact: true }).click();
  const retry = page.getByRole('button', { name: '重试', exact: true });
  await expect(retry).toBeVisible();
  await retry.click();
  await page.getByLabel('团队关键词', { exact: true }).focus();
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(page.getByLabel('团队关键词', { exact: true })).toBeFocused();
});

for (const width of [320, 390, 1280]) {
  test(`single detail collapse stays reachable and preserves other orders at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openScene(page, 'expandable-table');
    for (const id of ['ORD-001', 'ORD-002']) {
      await page.getByRole('button', { name: `展开 ${id} 明细`, exact: true }).click();
      await expect(detail(page, id)).toContainText('标准服务包');
    }
    await page.locator('[data-slot="table-container"]').evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    const close = detail(page).getByRole('button', { name: '收起 ORD-001 本条明细', exact: true });
    await expect(close).toBeVisible();
    if (width < 768) expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await close.press('Enter');
    await expect(detail(page)).toHaveCount(0);
    await expect(detail(page, 'ORD-002')).toContainText('标准服务包');
    const toggle = page.getByRole('button', { name: '展开 ORD-001 明细', exact: true });
    await expect(toggle).toBeFocused();
    expect(
      await toggle.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2),
        );
      }),
    ).toBe(true);
    await toggle.press('Enter');
    await expect(detail(page)).toContainText('标准服务包');
    await page.getByRole('button', { name: '收起全部', exact: true }).click();
    await expect(page.locator('[data-slot="table-detail-row"]')).toHaveCount(0);
  });
}

test('local detail collapse works during loading, empty and error without reviving cancelled content', async ({
  page,
}) => {
  await openScene(page, 'expandable-table');
  await page.getByText('查看状态示例', { exact: true }).click();
  for (const state of ['slow', 'empty', 'error']) {
    await chooseOption(
      page,
      page.getByLabel('明细状态', { exact: true }),
      state === 'error' ? '首次失败，可重试' : state,
    );
    await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
    await expect(detail(page)).toContainText(
      state === 'slow' ? '正在加载明细' : state === 'empty' ? '暂无商品明细' : '明细加载失败',
    );
    await detail(page).getByRole('button', { name: '收起 ORD-001 本条明细', exact: true }).click();
    await expect(detail(page)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }),
    ).toBeFocused();
  }
  await page.waitForTimeout(1500);
  await expect(detail(page)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(10);
});

test('tree summary separates actual matches from retained paths, descendants and selected nodes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const keyword of ['前端', ' FRONTEND ', '周宁']) {
    await search(page, '部门关键词', keyword);
    await expect(
      page.getByText('匹配 1 个 · 展示 3 个节点 · 已选 0 个', { exact: true }),
    ).toBeVisible();
  }
  await page.getByLabel('选择 前端团队', { exact: true }).check();
  await page.getByRole('button', { name: '收起全部', exact: true }).click();
  await expect(
    page.getByText('匹配 1 个 · 展示 3 个节点 · 已选 1 个', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('部门关键词', { exact: true }).fill('草稿');
  await expect(
    page.getByText('匹配 1 个 · 展示 3 个节点 · 已选 1 个', { exact: true }),
  ).toBeVisible();
  await search(page, '部门关键词', '研发部');
  await expect(
    page.getByText('匹配 1 个 · 展示 4 个节点 · 已选 0 个', { exact: true }),
  ).toBeVisible();
  await search(page, '部门关键词', '团队');
  await expect(
    page.getByText('匹配 2 个 · 展示 4 个节点 · 已选 0 个', { exact: true }),
  ).toBeVisible();
  await search(page, '部门关键词', '无匹配');
  await expect(
    page.getByText('匹配 0 个 · 展示 0 个节点 · 已选 0 个', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '重置筛选', exact: true }).click();
  await ready(page);
  await expect(page.getByText('共 9 个节点 · 已选 0 个', { exact: true })).toBeVisible();
  for (const keyword of ['   ', '']) {
    await search(page, '部门关键词', keyword);
    await ready(page);
    await expect(page.getByText('共 9 个节点 · 已选 0 个', { exact: true })).toBeVisible();
    await expect(page.getByText(/^匹配 \d+ 个 · 展示/)).toHaveCount(0);
  }
});

// AI modified: exercise real combined filters, submitted drafts, hidden criteria and reset across scenes.
for (const width of [390, 1280]) {
  test(`business filters combine and reset without applying drafts at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['fixed-table', 'expandable-table']) {
      await openScene(page, path);
      await chooseOption(page, page.getByLabel('订单地区', { exact: true }), '上海');
      await chooseOption(page, page.getByLabel('订单状态', { exact: true }), '待发货');
      await chooseOption(page, page.getByLabel('订单金额', { exact: true }), '5000元及以上');
      await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-001');
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await ready(page);
      await expect(rows(page)).toHaveCount(2);
      await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-013');
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await ready(page);
      await expect(rows(page)).toHaveCount(2);
      await chooseOption(page, page.getByLabel('订单渠道', { exact: true }), '渠道合作');
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: '重置筛选', exact: true }).click();
      await ready(page);
      await expect(page.getByLabel('订单地区', { exact: true })).toHaveText('全部');
      await expect(page.getByLabel('订单渠道', { exact: true })).toHaveText('全部');
      await expect(rows(page).first()).toHaveAttribute('data-row-id', 'ORD-001');
      await page.getByRole('button', { name: '下一页', exact: true }).click();
      await ready(page);
      await expect(rows(page).first()).not.toHaveAttribute('data-row-id', 'ORD-001');
    }
    await openScene(page, 'grouped-table');
    await chooseOption(page, page.getByLabel('业务区域', { exact: true }), '华南');
    await chooseOption(page, page.getByLabel('负责人', { exact: true }), '陈晨');
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await ready(page);
    await expect(rows(page)).toHaveCount(4);
    await expect(rows(page).first()).toContainText('华南业务');
    await page.getByRole('button', { name: /^一季度完成/ }).click();
    await ready(page);
    await expect(rows(page)).toHaveCount(4);
    await openScene(page, 'tree-table');
    await chooseOption(page, page.getByLabel('部门状态', { exact: true }), '已归档');
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await ready(page);
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText('运营中心');
    await expect(
      page.getByText('匹配 1 个 · 展示 2 个节点 · 已选 0 个', { exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel('选择 历史项目组', { exact: true })).toBeDisabled();
    await chooseOption(page, page.getByLabel('负责人', { exact: true }), '林安');
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '重置筛选', exact: true }).click();
    await ready(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

// AI modified: verify painted alignment and natural keyboard order, not just control visibility.
for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 667 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
  { width: 1512, height: 900 },
]) {
  test(`visible filter controls align and remain operable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    for (const [path, , label] of scenes) {
      await openScene(page, path);
      await expect(page.getByRole('button', { name: /更多筛选|收起筛选/ })).toHaveCount(0);
      await expect(page.getByLabel('负责人', { exact: true })).toBeVisible();
      const query = page.getByRole('button', { name: '查询', exact: true });
      const reset = page.getByRole('button', { name: '重置', exact: true });
      await expect(page.locator('[data-slot="table-filter-status"]')).toBeHidden();
      await expect(page.locator('form [data-slot="field-description"]')).toHaveCount(0);
      await page.getByLabel(label, { exact: true }).focus();
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('负责人', { exact: true })).toBeFocused();
      const labels =
        path === 'tree-table'
          ? ['部门状态']
          : path === 'grouped-table'
            ? ['业务区域', '更新日期']
            : ['订单状态', '订单地区', '订单渠道', '订单金额', '回款状态', '创建日期区间'];
      for (const field of labels) {
        await page.keyboard.press('Tab');
        await expect(page.getByLabel(field, { exact: true })).toBeFocused();
      }
      await page.keyboard.press('Tab');
      await expect(query).toBeFocused();
      const lastField = page.getByLabel(labels[labels.length - 1]!, { exact: true });
      const queryBox = (await query.boundingBox())!;
      const resetBox = (await reset.boundingBox())!;
      const fieldBox = (await lastField.boundingBox())!;
      expect(Math.abs(queryBox.y - resetBox.y)).toBeLessThan(1);
      expect(Math.abs(queryBox.height - fieldBox.height)).toBeLessThan(1);
      if (viewport.width >= 1280) {
        // Actions follow the last field as the shared grid changes column count.
        expect(queryBox.y).toBeGreaterThanOrEqual(fieldBox.y - 1);
      }
      for (const control of [lastField, query, reset]) {
        await control.scrollIntoViewIfNeeded();
        expect(
          await control.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            return [0.2, 0.8].every((fraction) =>
              element.contains(
                document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height * fraction),
              ),
            );
          }),
        ).toBe(true);
      }
      if (path !== 'tree-table') await expectPaginationUncovered(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  });
}

for (const [path, title, label] of scenes) {
  test(`${title} summaries remove one condition without applying drafts and recover from empty results`, async ({
    page,
  }) => {
    await openScene(page, path);
    await chooseOption(page, page.getByLabel('负责人', { exact: true }), '林安');
    const secondLabel =
      path === 'tree-table' ? '部门状态' : path === 'grouped-table' ? '业务区域' : '订单地区';
    const secondChoice =
      path === 'tree-table' ? '正常' : path === 'grouped-table' ? '华东' : '上海';
    await chooseOption(page, page.getByLabel(secondLabel, { exact: true }), secondChoice);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await ready(page);
    const summary = page.getByRole('group', { name: '查询条件摘要', exact: true });
    await expect(summary.getByRole('button')).toHaveCount(2);
    await page.getByLabel(label, { exact: true }).fill('未提交草稿');
    await expect(summary).not.toContainText('未提交草稿');
    await page.getByRole('button', { name: '移除 负责人：林安', exact: true }).click();
    await ready(page);
    await expect(summary).toBeFocused();
    await expect(summary.getByRole('button')).toHaveCount(1);
    await expect(page.getByLabel(label, { exact: true })).toHaveValue('未提交草稿');
    await expect(page.locator('[data-slot="table-filter-status"]')).toContainText('条件已修改');
    await expect(page.getByLabel('负责人', { exact: true })).toHaveText('全部');
    await page
      .getByRole('button', { name: `移除 ${secondLabel}：${secondChoice}`, exact: true })
      .click();
    await ready(page);
    await expect(page.getByLabel(label, { exact: true })).toBeFocused();
    await expect(summary).toHaveCount(0);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `移除 ${label}：未提交草稿`, exact: true }).click();
    await ready(page);
    await expect(page.getByLabel(label, { exact: true })).toHaveValue('');
    await expect(summary).toHaveCount(0);
    await expect(page.locator('[data-slot="table-filter-status"]')).not.toContainText('条件已修改');
  });
}

test('condition removal resets paging, retains sorting and reports loading and failure honestly', async ({
  page,
}) => {
  await openScene(page, 'fixed-table');
  await chooseOption(page, page.getByLabel('订单金额', { exact: true }), '5000元及以上');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await ready(page);
  await chooseOption(page, page.getByLabel('每页条数'), '10');
  await page.getByRole('button', { name: /^金额（元）/ }).click();
  await ready(page);
  await page.getByRole('button', { name: '下一页', exact: true }).click();
  await ready(page);
  await page.getByRole('button', { name: '移除 订单金额：5000元及以上', exact: true }).click();
  await ready(page);
  await expect(page.locator('[data-slot="table-pagination"]')).toContainText('第 1 / 4 页');
  await expect(page.locator('th[data-column="amount"]')).toHaveAttribute('aria-sort', 'ascending');
  await chooseOption(page, page.getByLabel('负责人', { exact: true }), '林安');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await ready(page);
  await preview(page, 'slow');
  const chip = page.getByRole('button', { name: '移除 负责人：林安', exact: true });
  await expect(chip).toBeDisabled();
  await expect(page.locator('[data-slot="table-search-summary"]')).toContainText('查询条件：');
  await ready(page);
  await expect(chip).toBeEnabled();
  await preview(page, 'error');
  await expect(page.getByText('列表加载失败，请重试。', { exact: true })).toBeVisible();
  await expect(page.locator('[data-slot="table-search-summary"]')).not.toContainText('已应用：');
  await chip.click();
  await expect(page.getByText('列表加载失败，请重试。', { exact: true })).toBeVisible();
  await expect(page.locator('[data-slot="table-search-summary"]')).toHaveCount(0);
  await page.getByRole('button', { name: '恢复正常列表', exact: true }).last().click();
  await ready(page);
  await expect(page.locator('[data-slot="table-pagination"]')).toContainText('共 32 条');
});

test('long submitted keywords wrap without overflow and reset clears hidden summaries', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openScene(page, 'fixed-table');
  const keyword = '超长订单关键词'.repeat(12);
  await search(page, '订单关键词', keyword);
  await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: `移除 订单关键词：${keyword}`, exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await ready(page);
  await expect(page.locator('[data-slot="table-search-summary"]')).toHaveCount(0);
});

for (const width of [320, 1280]) {
  test(`business context, unit prices and target gaps read clearly at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openScene(page, 'expandable-table');
    await expect(rows(page).first().locator('[data-column="customer"]')).toContainText(
      '林安 · 上海',
    );
    await page.getByRole('button', { name: '展开 ORD-001 明细', exact: true }).click();
    await expect(detail(page)).toContainText('标准服务包 × 2');
    await expect(detail(page)).toContainText('单价：¥ 384.00');
    await expect(detail(page)).toContainText('小计：¥ 768.00');
    await expect(detail(page)).toContainText('订单合计：¥ 1,280.00');
    await openScene(page, 'grouped-table');
    await expect(rows(page).first().locator('[data-column="gap"]')).toHaveText('还差 50');
    await page.getByRole('button', { name: '下一页', exact: true }).click();
    await ready(page);
    await expect(rows(page).first().locator('[data-column="gap"]')).toHaveText('已达标');
    await expect(rows(page).nth(1).locator('[data-column="gap"]')).toHaveText('超额 5');
  });
}

// AI modified: inspect the opened popup; a styled closed native select is not sufficient acceptance.
for (const width of [390, 1280]) {
  test(`filter dropdowns use styled options and preserve keyboard focus at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 568 });
    for (const [path] of scenes) {
      await openScene(page, path);
      const owner = page.getByRole('combobox', { name: '负责人', exact: true });
      await expect(page.locator('[data-slot="native-select-wrapper"]')).toHaveCount(0);
      await expect(owner).toHaveText('全部');
      const previousRows = await rows(page).allTextContents();
      await owner.focus();
      await owner.press('Space');
      const popup = page.getByRole('listbox');
      await expect(popup).toBeVisible();
      await expect(popup).toHaveAttribute('data-slot', 'select-content');
      const firstChoice = popup.getByRole('option', { name: '林安', exact: true });
      await expect(firstChoice).toBeVisible();
      const box = (await popup.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(568);
      // AI modified: check the final touch target after the popup's scale animation settles.
      if (width < 768)
        await expect
          .poll(async () => (await firstChoice.boundingBox())!.height)
          .toBeGreaterThanOrEqual(44);
      // Reka moves option focus asynchronously; verify that state before confirming selection.
      await expect(popup.getByRole('option', { name: '全部', exact: true })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(firstChoice).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(popup).toBeHidden();
      await expect(owner).toHaveText('林安');
      await expect(owner).toBeFocused();
      expect(await rows(page).allTextContents()).toEqual(previousRows);
      await owner.press('Space');
      await expect(popup).toBeVisible();
      await expect(firstChoice).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(popup.getByRole('option', { name: '陈晨', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(popup).toBeHidden();
      await expect(owner).toHaveText('林安');
      await expect(owner).toBeFocused();
      await chooseOption(page, owner, '');
      await expect(owner).toHaveText('全部');
      await chooseOption(page, owner, '陈晨');
      await page.getByRole('button', { name: '重置', exact: true }).click();
      await expect(owner).toHaveText('全部');
    }
  });
}

for (const width of [390, 1280]) {
  test(`single calendar filter applies only on query and clears at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 720 });
    await openScene(page, 'grouped-table');
    const date = page.getByRole('button', { name: '更新日期', exact: true });
    await date.click();
    const popup = page.getByRole('dialog', { name: '更新日期', exact: true });
    await expect(popup).toBeVisible();
    await popup
      .locator(
        '[data-reka-calendar-cell-trigger][data-value="2026-11-16"]:not([data-outside-view])',
      )
      .click();
    await expect(popup).toBeHidden();
    await expect(date).toContainText('2026-11-16');
    await expect(date).toBeFocused();
    await expect(rows(page)).toHaveCount(10);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByRole('group', { name: '查询条件摘要' })).toContainText(
      '更新日期：2026-11-16',
    );
    await date.click();
    await popup.getByRole('button', { name: '清空日期', exact: true }).click();
    await expect(date).toContainText('选择日期');
    await expect(rows(page)).toHaveCount(3);
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(rows(page)).toHaveCount(10);
    await date.click();
    await popup
      .locator(
        '[data-reka-calendar-cell-trigger][data-value="2026-11-01"]:not([data-outside-view])',
      )
      .click();
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.getByText('暂无结果', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '重置', exact: true }).click();
    await expect(date).toContainText('选择日期');
    await expect(rows(page)).toHaveCount(10);
  });
  for (const path of ['fixed-table', 'expandable-table']) {
    test(`${path} date range and multiple payments combine and reset at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 720 });
      await openScene(page, path);
      const period = page.getByRole('button', { name: '创建日期区间', exact: true });
      // AI modified: compare painted field styles to catch a date trigger reverting to action-button styling.
      const surfaces = await page
        .locator(
          '.table-search input, .table-search [data-slot="select-trigger"], .table-search [data-date-trigger]',
        )
        .evaluateAll((controls) =>
          controls.map((control) => {
            const style = getComputedStyle(control);
            return {
              background: style.backgroundColor,
              border: style.borderTopColor,
              weight: style.fontWeight,
              radius: style.borderRadius,
              height: control.getBoundingClientRect().height,
            };
          }),
        );
      for (const surface of surfaces) expect(surface).toEqual(surfaces[0]);
      await expect(period).toHaveCSS('font-size', '14px');
      expect((await period.boundingBox())!.width).toBeCloseTo(
        (await page.getByRole('combobox', { name: '负责人', exact: true }).boundingBox())!.width,
        0,
      );
      await period.click();
      const popup = page.getByRole('dialog', { name: '创建日期区间', exact: true });
      await expect(popup.locator('[data-slot="range-calendar-grid"]')).toHaveCount(
        width >= 768 ? 2 : 1,
      );
      await expect(popup.getByRole('button', { name: '确定', exact: true })).toHaveCount(0);
      const day = (date: string) =>
        popup.locator(
          `[data-reka-calendar-cell-trigger][data-value="${date}"]:not([data-outside-view])`,
        );
      await day('2026-11-10').click();
      await expect(popup).toBeVisible();
      await expect(popup.getByRole('status')).toHaveText('选择结束日期');
      await page.keyboard.press('Escape');
      await expect(period).toContainText('开始日期 至 结束日期');
      await expect(period).toBeFocused();
      await period.click();
      // Reverse clicks exercise calendar ordering; the query still receives an inclusive interval.
      await day('2026-11-12').click();
      await day('2026-11-10').click();
      await expect(popup).toBeHidden();
      await expect(period).toContainText('2026-11-10 至 2026-11-12');
      expect(
        await period
          .locator('[data-date-part]')
          .evaluateAll((parts) => parts.every((part) => part.scrollWidth <= part.clientWidth)),
      ).toBe(true);
      const payments = page.getByRole('combobox', { name: '回款状态', exact: true });
      await payments.click();
      const options = page.getByRole('listbox');
      await options.getByRole('option', { name: '未收款', exact: true }).click();
      await options.getByRole('option', { name: '部分收款', exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(payments).toContainText('未收款、部分收款');
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await expect(rows(page)).toHaveCount(4);
      await expect(page.getByRole('group', { name: '查询条件摘要' })).toContainText(
        '2026-11-10 至 2026-11-12',
      );
      await expect(page.getByRole('group', { name: '查询条件摘要' })).toContainText(
        '未收款、部分收款',
      );
      await period.click();
      await popup.getByRole('button', { name: '清空日期', exact: true }).click();
      await page.getByRole('button', { name: '查询', exact: true }).click();
      await expect(page.locator('[data-slot="table-pagination"]')).toContainText('共 22 条');
      await payments.click();
      await options.getByRole('button', { name: '清空选择', exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(payments).toContainText('全部（可多选）');
      await page.getByRole('button', { name: '重置', exact: true }).click();
      await expect(page.locator('[data-slot="table-pagination"]')).toContainText('共 32 条');
      await expect(page.getByRole('group', { name: '查询条件摘要' })).toHaveCount(0);
      await expect(period).toContainText('开始日期 至 结束日期');
    });
  }
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 844, height: 390 },
]) {
  test(`calendar popup remains reachable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openScene(page, 'fixed-table');
    const trigger = page.getByRole('button', { name: '创建日期区间', exact: true });
    await trigger.click();
    const popup = page.getByRole('dialog', { name: '创建日期区间', exact: true });
    await expect(popup).toBeVisible();
    await expect
      .poll(async () => {
        const box = (await popup.boundingBox())!;
        return (
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= viewport.width &&
          box.y + box.height <= viewport.height
        );
      })
      .toBe(true);
    const last = popup.locator(
      '[data-reka-calendar-cell-trigger][data-value="2026-11-30"]:not([data-outside-view])',
    );
    await last.click();
    await popup
      .locator(
        '[data-reka-calendar-cell-trigger][data-value="2026-11-29"]:not([data-outside-view])',
      )
      .click();
    await expect(popup).toBeHidden();
    await expect(trigger).toContainText('2026-11-29 至 2026-11-30');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('calendar month navigation and keyboard range selection keep the saved draft on cancel', async ({
  page,
}) => {
  await openScene(page, 'fixed-table');
  const trigger = page.getByRole('button', { name: '创建日期区间', exact: true });
  await trigger.click();
  const popup = page.getByRole('dialog', { name: '创建日期区间', exact: true });
  await popup.getByRole('button', { name: '上个月', exact: true }).click();
  await expect(popup.locator('[data-slot="range-calendar-month-label"]').first()).toHaveText(
    '2026年10月',
  );
  await popup.getByRole('button', { name: '下个月', exact: true }).click();
  await expect(popup.locator('[data-slot="range-calendar-month-label"]').first()).toHaveText(
    '2026年11月',
  );
  const day = (date: string) =>
    popup.locator(
      `[data-reka-calendar-cell-trigger][data-value="${date}"]:not([data-outside-view])`,
    );
  await day('2026-11-30').focus();
  await page.keyboard.press('ArrowRight');
  await expect(day('2026-12-01')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(day('2026-12-02')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(popup).toBeHidden();
  await expect(trigger).toContainText('2026-12-01 至 2026-12-02');
  await trigger.click();
  await day('2026-12-10').click();
  await page.keyboard.press('Escape');
  await expect(trigger).toContainText('2026-12-01 至 2026-12-02');
  await expect(trigger).toBeFocused();
  // AI modified: outside dismissal preserves the newly focused field and discards the unfinished range.
  await trigger.click();
  await day('2026-12-10').click();
  const keyword = page.getByRole('textbox', { name: '订单关键词', exact: true });
  await keyword.click();
  await expect(popup).not.toBeVisible();
  await expect(keyword).toBeFocused();
  await expect(trigger).toContainText('2026-12-01 至 2026-12-02');
});

// AI modified: real-time shortcuts update drafts only, including ranges spanning a year boundary.
for (const width of [390, 1280]) {
  test(`date presets preserve query drafts and handle year boundaries at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(new Date('2026-11-17T12:00:00+08:00'));
    await openScene(page, 'fixed-table');
    const trigger = page.getByRole('button', { name: '创建日期区间', exact: true });
    const popup = page.getByRole('dialog', { name: '创建日期区间', exact: true });
    for (const [label, expected] of [
      ['最近 7 天', '2026-11-11 至 2026-11-17'],
      ['最近 30 天', '2026-10-19 至 2026-11-17'],
      ['本月', '2026-11-01 至 2026-11-30'],
    ]) {
      await trigger.click();
      await popup.getByRole('button', { name: label, exact: true }).click();
      await expect(popup).toBeHidden();
      await expect(trigger).toContainText(expected!);
      await expect(trigger).toBeFocused();
      await expect(page.getByRole('group', { name: '查询条件摘要' })).toHaveCount(0);
      await expect(page.locator('[data-slot="table-pagination"]')).toContainText('共 32 条');
    }
    await trigger.click();
    await popup.getByRole('button', { name: '最近 7 天', exact: true }).click();
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.locator('[data-slot="table-pagination"]')).toContainText('共 18 条');
    await page.getByRole('button', { name: '重置', exact: true }).click();
    await expect(trigger).toContainText('开始日期 至 结束日期');
    await page.clock.setFixedTime(new Date('2027-01-01T12:00:00+08:00'));
    await trigger.click();
    await popup.getByRole('button', { name: '最近 7 天', exact: true }).click();
    await expect(trigger).toContainText('2026-12-26 至 2027-01-01');
    await trigger.click();
    await popup.getByRole('button', { name: '本月', exact: true }).click();
    await expect(trigger).toContainText('2027-01-01 至 2027-01-31');
  });
}
