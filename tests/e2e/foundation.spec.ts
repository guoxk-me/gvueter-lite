import { expect, test } from '@playwright/test';
// AI modified: shell regressions now enter through the Mock login instead of a hard-coded identity.
test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
});

// AI modified: the first keyboard stop bypasses chrome without replacing query/hash or opening another tab.
test('skip link focuses main content without changing the current route', async ({ page }) => {
  await page.goto('/system/users?mode=keyboard#details');
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
  const skip = page.getByRole('link', { name: '跳到主内容', exact: true });
  const main = page.getByRole('main');
  expect((await skip.boundingBox())!.width).toBe(1);
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  expect((await skip.boundingBox())!.width).toBeGreaterThan(80);
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();
  await expect(page).toHaveURL(/\/system\/users\?mode=keyboard#details$/);
  expect((await skip.boundingBox())!.width).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await skip.focus();
  await skip.press('Enter');
  await expect(main).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const platform of ['MacIntel', 'Win32', 'Linux x86_64']) {
  test(`header search hint matches ${platform}`, async ({ page }) => {
    await page.addInitScript((platformName) => {
      Object.defineProperty(navigator, 'platform', { configurable: true, value: platformName });
    }, platform);
    await page.goto('/');
    const isMac = platform === 'MacIntel';
    const search = page.getByRole('button', { name: '搜索菜单', exact: true });
    await expect(search.locator('kbd')).toHaveText(isMac ? '⌘ K' : 'Ctrl K');
    await expect(search).toHaveAttribute('aria-keyshortcuts', isMac ? 'Meta+K' : 'Control+K');
    await search.focus();
    await page.keyboard.press(isMac ? 'Meta+k' : 'Control+k');
    await expect(page.getByRole('combobox', { name: '菜单名称', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
  });
}

// AI modified: unavailable or rejected fullscreen must explain the failure and never claim to be active.
test('fullscreen handles browser restrictions without entering a false active state', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
  });
  await page.goto('/');
  const fullscreen = page.getByRole('button', { name: '全屏显示', exact: true });
  await expect(fullscreen).toHaveAttribute('aria-disabled', 'true');
  await fullscreen.hover();
  await expect(page.getByRole('tooltip')).toHaveText('当前浏览器不支持全屏');
  await fullscreen.press('Enter');
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
});

test('fullscreen request rejection leaves the control available for retry', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestFullscreen = () =>
      Promise.reject(new TypeError('Permission denied'));
  });
  await page.goto('/');
  const fullscreen = page.getByRole('button', { name: '全屏显示', exact: true });
  await fullscreen.click();
  await expect(page.getByText('无法进入全屏，请检查浏览器设置。', { exact: true })).toBeVisible();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
  await expect(fullscreen).toHaveAttribute('aria-disabled', 'false');
});

test('not-found canvas keeps the return action reachable on a short mobile viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 360 });
  await page.goto('/a-page-that-does-not-exist');
  const home = page.getByRole('link', { name: '返回首页', exact: true });
  await expect(home).toBeInViewport({ ratio: 1 });
  await expect(home).toHaveCSS('height', '44px');
  const dimensions = await page
    .locator('main')
    .evaluate((content) => ({ height: content.clientHeight, scroll: content.scrollHeight }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.height);
  await home.click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
});
