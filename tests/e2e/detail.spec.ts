import { test, expect } from '@playwright/test';

test('the detail example supports keyboard copy, history and printing', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/detail');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await expect(page.getByRole('heading', { name: '采购单详情' })).toBeVisible();
  await page.getByRole('button', { name: '复制采购单号' }).press('Enter');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('PO-2026-0418');
  await page.getByRole('button', { name: '审批记录' }).click();
  await expect(page.getByText('已提交申请', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '审批记录' }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByText('已提交申请', { exact: false })).toBeVisible();
  await expect(page.getByText('PO-2026-0418', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#app-sidebar')).toBeHidden();
  await expect(page.locator('#shell-page-title')).toBeHidden();
  await expect(tabs).toBeHidden();
  await expect(page.locator('.purchase-order button:visible')).toHaveCount(0);
});
