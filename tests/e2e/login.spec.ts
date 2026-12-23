import brand from '../../src/config/brand-defaults.json' with { type: 'json' };
import { expect, test } from '@playwright/test';

// AI modified: an opaque inner input would cover the password group's rounded corners.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`password field keeps its inner background transparent in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/login');
    const password = page.locator('#login-password');
    await page.addStyleTag({ content: '#login-password { transition: none; }' });
    await password.hover();
    await expect(password).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await password.click();
    await expect(password).toBeFocused();
    await expect(password).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  });
}

// AI modified: verify standalone entry and form interactions in both dev and production builds.
test('login supports validation, password visibility and keyboard help without moving fields', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page).toHaveTitle(`登录 · ${brand.name} ${brand.edition}`);
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: '已打开的页面' })).toHaveCount(0);
  const username = page.getByLabel('用户名', { exact: true });
  const password = page.getByLabel('密码', { exact: true });
  const initialBounds = await password.boundingBox();
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(username).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(2);
  expect(await password.boundingBox()).toEqual(initialBounds);
  await username.fill('admin');
  await username.press('Enter');
  await expect(password).toBeFocused();
  await password.fill('123456');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('123456');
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
  const isProduction = testInfo.project.name === 'production';
  const backendRequests: string[] = [];
  const errors: string[] = [];
  const isApi = (url: URL) => url.pathname.startsWith('/api/');
  if (isProduction) {
    page.on('request', (request) => {
      if (isApi(new URL(request.url()))) backendRequests.push(request.url());
    });
  } else {
    // The dashboard uses /api through MSW. Reject any request that escapes to the network.
    await page.context().route(isApi, async (route) => {
      backendRequests.push(route.request().url());
      await route.abort();
    });
  }
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('checkbox', { name: '记住我' }).check();
  const rolesRequest = isProduction
    ? undefined
    : page.waitForResponse((response) => new URL(response.url()).pathname === '/api/roles');
  await page.getByLabel('密码', { exact: true }).press('Enter');
  if (isProduction) {
    await expect(page.getByRole('status')).toHaveText('登录服务尚未接入，请稍后再试。');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('aside')).toHaveCount(0);
    await page.goto('/system/roles?filter=active');
    await expect(page).toHaveURL(/\/login\?redirect=/);
    expect(backendRequests).toEqual([]);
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
  expect(stored).not.toContain('123456');
  expect(stored).not.toContain('admin');
  const rolesResponse = await rolesRequest;
  expect(rolesResponse?.fromServiceWorker()).toBe(true);
  expect(rolesResponse?.ok()).toBe(true);
  expect(backendRequests).toEqual([]);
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

test('a slow destination keeps successful login busy without showing a password error', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'development', 'Requires the development login gateway.');
  let releaseDestination!: () => void;
  const destination = new Promise<void>((resolve) => {
    releaseDestination = resolve;
  });
  // AI modified: block the worker-owned module fetch before asserting the pending UI.
  let markRequested!: () => void;
  const requested = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  await page.context().route(
    (url) => url.pathname.endsWith('/HomePage.vue'),
    async (route) => {
      markRequested();
      await destination;
      await route.continue();
    },
  );
  try {
    await page.goto('/login');
    await page.locator('#login-username').fill('admin');
    await page.locator('#login-password').fill('123456');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await requested;
    await expect(page.locator('#login-password')).toHaveValue('123456');
    await expect(page.locator('#login-password-error')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '登录中…' })).toBeDisabled();
  } finally {
    releaseDestination();
  }
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
});

test('demo account choices follow the active login gateway', async ({ page }, testInfo) => {
  await page.goto('/login');
  const accounts = page.getByRole('region', { name: '演示账号快捷填充' });
  if (testInfo.project.name === 'production') {
    await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
    await expect(accounts).toHaveCount(0);
    await expect(page.getByRole('button', { name: /超级管理员|业务专员/ })).toHaveCount(0);
    return;
  }
  await accounts.getByRole('button', { name: /业务专员/ }).click();
  await expect(page.getByLabel('用户名', { exact: true })).toHaveValue('lin.wei');
  await expect(page.getByLabel('密码', { exact: true })).toHaveValue('demo-only');
  await accounts.getByRole('button', { name: /超级管理员/ }).click();
  await expect(page.getByLabel('用户名', { exact: true })).toHaveValue('admin');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
});
