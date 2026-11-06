import { expect, test } from '@playwright/test';

// AI modified: verify standalone entry and form interactions in both dev and production builds.
test('login supports validation, password visibility and keyboard help without moving fields', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page).toHaveTitle('登录 · Gvueter Lite');
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: '已打开的页面' })).toHaveCount(0);
  const username = page.getByLabel('用户名', { exact: true });
  const password = page.getByLabel('密码', { exact: true });
  const initialBounds = await password.boundingBox();
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(username).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(2);
  expect(await password.boundingBox()).toEqual(initialBounds);
  await username.fill('demo-user');
  await username.press('Enter');
  await expect(password).toBeFocused();
  await password.fill('demo-only');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('demo-only');
  await page.getByRole('button', { name: '隐藏密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  const remember = page.getByRole('checkbox', { name: '记住我' });
  await expect(remember).not.toBeChecked();
  await remember.press('Space');
  await expect(remember).toBeChecked();
  const help = page.getByRole('button', { name: '忘记密码？', exact: true });
  await help.press('Enter');
  await expect(page.getByText('请联系管理员重置密码。', { exact: true })).toBeVisible();
  expect(await password.boundingBox()).toEqual(initialBounds);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(page.getByText('请联系管理员重置密码。', { exact: true })).toBeHidden();
  await help.click();
  await username.click();
  await expect(page.getByText('请联系管理员重置密码。', { exact: true })).toBeHidden();
  await expect(username).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
});

test('Mock submission enters the shell while production remains unavailable', async ({
  page,
}, testInfo) => {
  const apiRequests: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('demo-user');
  await page.getByLabel('密码', { exact: true }).fill('demo-only');
  await page.getByRole('checkbox', { name: '记住我' }).check();
  await page.getByLabel('密码', { exact: true }).press('Enter');
  if (testInfo.project.name === 'production') {
    await expect(page.getByRole('status')).toHaveText('登录服务尚未接入，请稍后再试。');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('aside')).toHaveCount(0);
    await page.goto('/system/roles?filter=active');
    await expect(page).toHaveURL(/\/login\?redirect=/);
    expect(apiRequests).toEqual([]);
    return;
  }
  await expect(page.getByRole('button', { name: '登录中…', exact: true })).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('正在验证账号，请稍候…');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '个人信息：示例用户' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: '已打开的页面' }).getByRole('link'),
  ).toHaveCount(1);
  const stored = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage, document.cookie]),
  );
  expect(stored).not.toContain('demo-only');
  expect(stored).not.toContain('demo-user');
  expect(apiRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('narrow and short login viewports keep controls accessible without horizontal scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeInViewport();
  await page.getByRole('button', { name: '忘记密码？', exact: true }).click();
  await expect(page.getByText('请联系管理员重置密码。', { exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 375, height: 400 });
  await page.getByRole('button', { name: '登录', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
