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

test('cached user search retains its draft across role navigation', async ({ page }) => {
  const { menu, tabs } = await openWorkspace(page, '/system/users');
  const search = page.locator('main input').first();
  await search.fill('kept draft');
  await menu.getByRole('link', { name: '角色管理' }).click();
  await tabs.getByRole('link', { name: '用户管理' }).click();
  await expect(search).toHaveValue('kept draft');
});
