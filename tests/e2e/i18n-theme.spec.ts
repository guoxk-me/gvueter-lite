import brand from '../../src/config/brand-defaults.json' with { type: 'json' };
import { expect, test, type Page } from '@playwright/test';

const PREFERENCES_KEY = 'gvueter.display-preferences.v1';

async function signIn(page: Page, locale: 'zh-CN' | 'en-US' = 'zh-CN') {
  await page.goto('/login');
  if (locale === 'en-US') {
    await page.getByLabel('Username', { exact: true }).fill('admin');
    await page.getByLabel('Password', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  } else {
    await page.getByLabel('用户名', { exact: true }).fill('admin');
    await page.getByLabel('密码', { exact: true }).fill('123456');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  }
}

test.describe('browser locale detection and fallback', () => {
  test.use({ locale: 'en-US' });

  test('auto-detects English from browser without persisting an explicit override', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    expect(await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY)).toBeNull();
  });
});

test.describe('unsupported browser locale fallback', () => {
  test.use({ locale: 'fr-FR' });

  test('falls back to Simplified Chinese for unsupported browser locales', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    expect(await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY)).toBeNull();
  });
});

test('standalone login switchers directly toggle language and dark mode into authenticated shell', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();

  await page.getByRole('button', { name: '切换为 English', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');

  await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page.getByLabel('Username', { exact: true }).fill('admin');
  await page.getByLabel('Password', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
});

test('header direct toggles and drawer controls update shell, search, tables and color mode', async ({
  page,
}) => {
  await signIn(page, 'zh-CN');
  await page.goto('/components/tables');
  await expect(page.getByRole('heading', { name: '基础表格', exact: true })).toBeVisible();

  // Direct one-click switch to English via header icon (no popover)
  await page.getByRole('button', { name: '切换为 English', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Basic Table', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Open pages', exact: true })).toContainText(
    'Basic Table',
  );
  await expect(page).toHaveTitle(`Basic Table · ${brand.name} ${brand.edition}`);
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();

  // Menu search matches translated English labels case-insensitively
  await page.getByRole('button', { name: 'Search menu', exact: true }).click();
  const combobox = page.getByRole('dialog').getByRole('combobox');
  await combobox.fill('grouped');
  await combobox.press('Enter');
  await expect(page).toHaveURL(/\/components\/grouped-table$/);
  await expect(page.getByRole('heading', { name: 'Grouped Headers', exact: true })).toBeVisible();

  // Verify system color mode follows OS media changes while explicit mode stays pinned
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');

  // Direct one-click color mode toggle flips to light without opening a popover
  await page.getByRole('button', { name: 'Switch to light mode', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light');

  // OS changes do not override explicit light selection
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

  // Open Display preferences drawer and test shadcn-vue Select + 3-state color mode buttons
  await page.getByRole('button', { name: 'Display preferences', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Display preferences', exact: true });
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('#visual-assist')).toHaveText('None');
  const localeTrigger = drawer.locator('#preference-locale');
  await localeTrigger.click();
  await page.getByRole('option', { name: '简体中文', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '显示偏好', exact: true })).toBeVisible();

  await expect(page.locator('#visual-assist')).toHaveText('无');
  // Close drawer and verify main page heading updated, then verify mobile layout & direct toggle
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: '多级表头', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // Tapping color mode toggle on mobile directly returns to dark (matching OS dark -> system)
  await page.getByRole('button', { name: '切换到深色模式', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');
});

test('syncs locale and color mode across tabs and resets defaults cleanly without signing out', async ({
  context,
  page,
}) => {
  await signIn(page, 'zh-CN');
  const peer = await context.newPage();
  await peer.goto('/');
  await expect(peer.getByRole('heading', { name: '首页', exact: true })).toBeVisible();

  await page.getByRole('button', { name: '切换为 English', exact: true }).click();
  await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();

  await expect(peer.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(peer.locator('html')).toHaveClass(/\bdark\b/);

  // Reset defaults clears storage key and restores both windows without signing out
  await page.getByRole('button', { name: 'Display preferences', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Display preferences', exact: true })
    .getByRole('button', { name: 'Reset defaults', exact: true })
    .click();

  await expect(page.getByRole('dialog', { name: '显示偏好', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  await expect(peer.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  await expect(peer.locator('html')).not.toHaveClass(/\bdark\b/);
  expect(await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY)).toBeNull();
  await peer.close();
});
