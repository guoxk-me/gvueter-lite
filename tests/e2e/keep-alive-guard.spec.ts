import { expect, test, type Page } from '@playwright/test';

async function openWorkspace(page: Page, path: string) {
  await page.goto('/login?redirect=' + encodeURIComponent(path));
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path + '$'));
  return {
    menu: page.getByRole('navigation', { name: '主导航' }),
    tabs: page.getByRole('navigation', { name: '已打开的页面' }),
  };
}

// AI modified: use the actual tab links, context menu and form controls to distinguish caching from remounting.
test('cached drafts survive switching and batch dismissal is atomic', async ({ page }) => {
  const { menu, tabs } = await openWorkspace(page, '/components/forms');
  const age = page.getByLabel('年龄（数字）', { exact: true });
  await age.fill('abc');
  expect(
    await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(true);
  await expect(tabs.getByRole('img', { name: '有未保存的修改' })).toHaveCount(1);
  await menu.locator('[href="/components/extended-forms"]').click();
  await page.getByRole('radio', { name: /蓝绿部署/ }).click();
  await expect(tabs.getByRole('img', { name: '有未保存的修改' })).toHaveCount(2);
  await tabs.locator('[data-tab-name="forms"]').click();
  await expect(age).toHaveValue('abc');
  await tabs.locator('[data-tab-name="home"]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: '关闭全部' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('基础表单');
  await expect(confirm).toContainText('扩展表单');
  await confirm.getByRole('button', { name: '继续编辑' }).click();
  await expect(tabs.getByRole('link')).toHaveCount(3);
  await expect(age).toHaveValue('abc');
  await tabs.getByRole('button', { name: '关闭基础表单标签' }).click();
  await confirm.getByRole('button', { name: '放弃修改' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(tabs.locator('[data-tab-name="forms"]')).toHaveCount(0);
  await menu.locator('[href="/components/forms"]').click();
  await expect(age).toHaveValue('28');
  await tabs.locator('[data-tab-name="extended-forms"]').click();
  await expect(page.getByRole('radio', { name: /蓝绿部署/ })).toBeChecked();
  await tabs.locator('[data-tab-name="home"]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: '关闭全部' }).click();
  await confirm.getByRole('button', { name: '放弃修改' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(tabs.getByRole('link')).toHaveCount(1);
  expect(
    await page.evaluate(() =>
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ),
  ).toBe(true);
});

test('uncached profile protects edits on browser back and between sections', async ({ page }) => {
  await openWorkspace(page, '/');
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '个人资料', exact: true }).click();
  const name = page.getByLabel('显示名称', { exact: true });
  await name.fill('尚未保存');
  await page.goBack();
  const confirm = page.getByRole('alertdialog');
  await confirm.getByRole('button', { name: '继续编辑' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(name).toHaveValue('尚未保存');
  await page.getByRole('tab', { name: '安全密码', exact: true }).click();
  await confirm.getByRole('button', { name: '继续编辑' }).click();
  await expect(page.getByRole('tab', { name: '基本资料', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page).toHaveURL(/\/profile$/);
  await expect(name).toHaveValue('尚未保存');
  await page.goBack();
  await confirm.getByRole('button', { name: '放弃修改' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('table refresh keeps pagination and search draft; reload restores only tab addresses', async ({
  page,
}) => {
  const { menu, tabs } = await openWorkspace(page, '/components/tables');
  await expect(page.getByText('PRJ-001', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '下一页', exact: true }).click();
  await expect(page.getByText('PRJ-011', { exact: true })).toBeVisible();
  const keyword = page.getByLabel('项目关键词', { exact: true });
  await keyword.fill('筛选草稿');
  const tableTab = tabs.locator('[data-tab-name="tables"]');
  await tableTab.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '刷新当前页' }).click();
  await expect(keyword).toHaveValue('筛选草稿');
  await menu.getByRole('button', { name: '表单', exact: true }).press('ArrowRight');
  await menu.locator('[href="/components/forms"]').click();
  await expect(page).toHaveURL(/\/components\/forms$/);
  await tableTab.click();
  await expect(keyword).toHaveValue('筛选草稿');
  await expect(page.getByText('PRJ-011', { exact: true })).toBeVisible();
  await expect(tabs.getByRole('img', { name: '有未保存的修改' })).toHaveCount(0);
  await page.reload();
  await expect(tabs.locator('[data-tab-name="forms"]')).toBeVisible();
  await expect(keyword).toHaveValue('');
});

test('browser back hides a cached table dialog and releases its focus trap', async ({ page }) => {
  const { menu } = await openWorkspace(page, '/components/forms');
  await menu.getByRole('button', { name: '表格', exact: true }).press('ArrowRight');
  await menu.locator('[href="/components/tables"]').click();
  await page.getByRole('button', { name: '视图', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '视图设置' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/components\/forms$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('用户名', { exact: true }).fill('another-page');
  await expect(page.getByLabel('用户名', { exact: true })).toBeFocused();
});

test('explicit logout confirms hidden edits and clears the account workspace', async ({ page }) => {
  const { tabs } = await openWorkspace(page, '/components/forms');
  await page.getByLabel('用户名', { exact: true }).fill('logout-draft');
  await tabs.locator('[data-tab-name="home"]').click();
  await expect(page).toHaveURL(/\/$/);
  const account = page.getByRole('button', { name: /个人信息：/ });
  const logout = page.getByRole('button', { name: '退出登录', exact: true });
  await account.click();
  await logout.click();
  await page.getByRole('alertdialog').getByRole('button', { name: '继续编辑' }).click();
  await expect(tabs.locator('[data-tab-name="forms"]')).toBeVisible();
  await account.click();
  await logout.click();
  await page.getByRole('alertdialog').getByRole('button', { name: '放弃修改' }).click();
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(sessionStorage).filter((key) => key.startsWith('gvueter.tabs.v1:')),
    ),
  ).toEqual([]);
});

test('workspace release prompts preserve dirty forms and deduplicate deferred versions', async ({
  page,
  context,
}) => {
  let release = 'test-build-a';
  let checks = 0;
  await page.exposeFunction('readReleaseFixture', () => {
    checks++;
    return release;
  });
  // AI modified: switch the manifest above the service worker so offline and visibility events use the same fixture.
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const address = input instanceof Request ? input.url : String(input);
      if (new URL(address, location.href).pathname === '/version.json') {
        const fixture = window as typeof window & { readReleaseFixture: () => Promise<string> };
        return Response.json({ version: await fixture.readReleaseFixture() });
      }
      return original(input, init);
    };
  });
  await openWorkspace(page, '/components/forms');
  const banner = page
    .getByRole('status', { includeHidden: true })
    .filter({ hasText: '新版本已发布' });
  await banner.getByRole('button', { name: '稍后' }).click();
  const last = checks;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => checks).toBeGreaterThan(last);
  await expect(banner).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByText('网络已断开', { exact: false })).toBeVisible();
  release = 'test-build-b';
  await context.setOffline(false);
  const age = page.getByLabel('年龄（数字）', { exact: true });
  await age.fill('draft');
  await banner.getByRole('button').first().click();
  const discard = page.getByRole('alertdialog');
  await discard.getByRole('button', { name: '继续编辑' }).click();
  await expect(age).toHaveValue('draft');
  await banner.getByRole('button').first().click();
  await expect(discard).toBeVisible();
  release = 'test-build-a';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(banner).toHaveCount(0);
  await discard.getByRole('button', { name: '放弃修改' }).click();
  await expect(discard).toHaveCount(0);
  await expect(age).toHaveValue('draft');
  release = 'test-build-c';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await banner.getByRole('button').first().click();
  await discard.getByRole('button', { name: '放弃修改' }).click();
  await expect(age).toHaveValue('28');
});
