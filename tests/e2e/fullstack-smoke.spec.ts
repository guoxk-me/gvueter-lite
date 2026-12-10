import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, password: string) {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('smoke-admin');
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

test('first login, change password and open RBAC pages', async ({ page }) => {
  const temporaryPassword = process.env.FULLSTACK_TEMP_PASSWORD!;
  const password = 'Smoke-' + randomUUID();
  await login(page, temporaryPassword);
  await page.getByLabel('当前密码', { exact: true }).fill(temporaryPassword);
  await page.getByLabel('新密码', { exact: true }).fill(password);
  await page.getByLabel('确认新密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '确认修改' }).click();
  await expect(page.locator('header h1')).toHaveText('首页');
  await page.goto('/system/users');
  await expect(page.getByRole('row').filter({ hasText: 'smoke-admin' })).toBeVisible();
  await page.goto('/system/roles');
  await expect(page.getByRole('heading', { name: '角色管理' })).toBeVisible();
});
