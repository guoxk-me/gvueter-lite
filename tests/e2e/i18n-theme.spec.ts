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

  const loginForm = page.getByRole('form');
  const localeButton = loginForm.getByRole('button', { name: '切换为 English', exact: true });
  await localeButton.hover();
  await expect(page.getByRole('tooltip', { name: '切换为 English' })).toBeVisible();
  await localeButton.click();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');

  const themeButton = loginForm.getByRole('button', { name: 'Switch to light mode', exact: true });
  await page.keyboard.press('Tab');
  await expect(themeButton).toBeFocused();
  await expect(page.getByRole('tooltip', { name: 'Switch to light mode' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(themeButton).toHaveAttribute('data-color-mode', 'system');
  await themeButton.press('Enter');
  await loginForm.getByRole('button', { name: 'Switch to dark mode', exact: true }).press('Enter');
  await expect(loginForm.getByRole('button', { name: 'Switch to system mode' })).toHaveAttribute(
    'data-color-mode',
    'dark',
  );
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
  await expect(loginForm.getByRole('alert')).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page.getByLabel('Username', { exact: true }).fill('admin');
  await page.getByLabel('Password', { exact: true }).fill('123456');
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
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
  await page.getByRole('button', { name: 'Switch to light mode', exact: true }).click();
  await page.getByRole('button', { name: 'Switch to dark mode', exact: true }).click();

  await expect(peer.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(peer.locator('html')).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: 'Switch to system mode', exact: true }).click();
  await expect(peer.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute(
    'data-color-mode',
    'system',
  );
  await peer.emulateMedia({ colorScheme: 'dark' });
  await expect(peer.locator('html')).toHaveClass(/\bdark\b/);
  await peer.emulateMedia({ colorScheme: 'light' });
  await expect(peer.locator('html')).not.toHaveClass(/\bdark\b/);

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
