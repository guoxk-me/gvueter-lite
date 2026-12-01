import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, username = 'admin') {
  await page.getByLabel('用户名', { exact: true }).fill(username);
  await page
    .getByLabel('密码', { exact: true })
    .fill(username === 'other-user' ? 'demo-only' : '123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible();
}
async function scenario(page: Page, name: string) {
  await page.evaluate(async (name) => {
    const response = await fetch('/_mock/auth/scenario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(name),
    });
    if (!response.ok) throw new Error('Scenario setup failed');
  }, name);
}
async function signOut(page: Page, name = '示例用户') {
  await page.getByRole('button', { name: `个人信息：${name}`, exact: true }).click();
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
}

test('deep-link login, refresh and an authenticated login visit retain the safe destination', async ({
  page,
}) => {
  await page.goto('/components/forms?mode=first#details');
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.locator('aside')).toHaveCount(0);
  await signIn(page);
  await expect(page).toHaveURL(/\/components\/forms\?mode=first#details$/);
  await scenario(page, 'slow-restore');
  await page.reload();
  await expect(page.getByRole('heading', { name: '正在恢复登录' })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '基础表单', exact: true })).toBeVisible();
  await scenario(page, 'normal');
  await page.goto('/login?redirect=%2Fsystem%2Froles%3Ffilter%3Dactive');
  await expect(page).toHaveURL(/\/system\/roles\?filter=active$/);
  await expect(page.getByRole('button', { name: '个人信息：示例用户' })).toBeVisible();
});

test('wrong credentials and service failure preserve input and allow retry', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  const password = page.getByLabel('密码', { exact: true });
  await password.fill('wrong-password');
  await password.press('Enter');
  await expect(page.getByRole('status')).toHaveText('用户名或密码不正确，请重试。');
  await expect(password).toBeFocused();
  await expect(password).toHaveValue('wrong-password');
  await scenario(page, 'login-failure');
  await password.fill('123456');
  await password.press('Enter');
  await expect(page.getByRole('status')).toHaveText('登录服务暂时不可用，请重试。');
  await expect(password).toHaveValue('123456');
  await scenario(page, 'normal');
  await password.press('Enter');
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
});

test('restore failure offers retry without discarding the server session', async ({ page }) => {
  await page.goto('/system/users?tab=active');
  await signIn(page);
  await scenario(page, 'restore-failure');
  await page.reload();
  await expect(page.getByRole('heading', { name: '暂时无法恢复登录' })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
  await scenario(page, 'normal');
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/users\?tab=active$/);
  await expect(page.getByRole('heading', { name: '用户管理', exact: true })).toBeVisible();
});

test('expired sessions return to login and successful logout clears tabs and browser-back access', async ({
  page,
}) => {
  await page.goto('/components/tables');
  await signIn(page);
  await page.evaluate(() => fetch('/_mock/auth/expire', { method: 'POST' }));
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '角色管理', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await signIn(page);
  await expect(page.getByRole('heading', { name: '角色管理', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '基础表单', exact: true })
    .click();
  await expect(page).toHaveURL(/\/components\/forms$/);
  await signOut(page);
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  await signIn(page, 'other-user');
  await expect(page.getByRole('button', { name: '个人信息：另一位用户' })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: '已打开的页面' })
      .getByRole('link', { name: '基础表格', exact: true }),
  ).toHaveCount(0);
});

for (const failure of ['logout-failure', 'logout-unknown']) {
  test(`${failure} survives refresh and can be explicitly retried`, async ({ page }) => {
    await page.goto('/system/roles');
    await signIn(page);
    await scenario(page, failure);
    await signOut(page);
    await expect(page.getByRole('heading', { name: '退出尚未确认' })).toBeVisible();
    await expect(page.locator('aside')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: '退出尚未确认' })).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath(`gvueter-session-${failure}.png`),
      fullPage: true,
    });
    await scenario(page, 'normal');
    await page.getByRole('button', { name: '重试退出', exact: true }).click();
    await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
    await page.goto('/system/roles');
    await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  });
}

test('another window changing identity clears the old UI and requires deliberate reentry', async ({
  page,
  context,
}) => {
  await page.goto('/system/roles');
  await signIn(page);
  const second = await context.newPage();
  await second.goto('/');
  await signOut(second);
  await expect(second.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  await signIn(second, 'other-user');
  await expect(page.getByRole('heading', { name: '登录状态已变化' })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
  await page.getByRole('button', { name: '重新进入', exact: true }).click();
  await expect(page.getByRole('button', { name: '个人信息：另一位用户' })).toBeVisible();
  await second.close();
});

test('unsafe return URLs cannot leave the application or loop through login', async ({ page }) => {
  await page.goto('/login?redirect=https%3A%2F%2Fevil.invalid');
  await signIn(page);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/login?redirect=%2Flogin');
  await expect(page).toHaveURL(/\/$/);
});

test('remember choice reaches the Mock lifetime and explicit relogin does not erase an uncertain exit prematurely', async ({
  page,
}) => {
  await page.goto('/login');
  await signIn(page);
  const ordinaryLifetime = await page.evaluate(async () => {
    const response = await fetch('/_mock/auth/session');
    const body = await response.json();
    return body.data.expiresAt - Date.now();
  });
  expect(ordinaryLifetime).toBeGreaterThan(8 * 60 * 60 * 1000 - 10_000);
  expect(ordinaryLifetime).toBeLessThanOrEqual(8 * 60 * 60 * 1000);
  await scenario(page, 'logout-failure');
  await signOut(page);
  await page.getByRole('button', { name: '重新登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '退出尚未确认' })).toBeVisible();
  await page.getByRole('button', { name: '重新登录', exact: true }).click();
  await page.getByRole('checkbox', { name: '记住我' }).check();
  await signIn(page, 'other-user');
  await expect(page.getByRole('button', { name: '个人信息：另一位用户' })).toBeVisible();
  const rememberedLifetime = await page.evaluate(async () => {
    const response = await fetch('/_mock/auth/session');
    const body = await response.json();
    return body.data.expiresAt - Date.now();
  });
  expect(rememberedLifetime).toBeGreaterThan(7 * 24 * 60 * 60 * 1000 - 10_000);
  expect(rememberedLifetime).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
  await page.reload();
  await expect(page.getByRole('button', { name: '个人信息：另一位用户' })).toBeVisible();
});

// AI modified: browser suspension can restart the mock worker while the page and session remain open.
test('navigation keeps its session after the mock worker restarts', async ({ page, context }) => {
  await page.goto('/components/tables');
  await signIn(page);
  const worker = await context.newCDPSession(page);
  await worker.send('ServiceWorker.enable');
  await worker.send('ServiceWorker.stopAllWorkers');
  const restoration = page.waitForResponse((response) =>
    response.url().endsWith('/_mock/auth/session'),
  );
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '角色管理', exact: true })
    .click();
  const response = await restoration;
  expect(await response.headerValue('content-type')).toContain('application/json');
  await expect(page.getByRole('heading', { name: '角色管理', exact: true })).toBeVisible();
  await worker.send('ServiceWorker.stopAllWorkers');
  await page.getByRole('button', { name: '关闭角色管理标签', exact: true }).click();
  await expect(page.getByRole('heading', { name: '基础表格', exact: true })).toBeVisible();
  await worker.detach();
});

// AI modified: only the dev server's explicit unhandled-worker response allows replaying a login or logout.
test('login and logout recover after the mock worker stops', async ({ page, context }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  const worker = await context.newCDPSession(page);
  await worker.send('ServiceWorker.enable');
  await worker.send('ServiceWorker.stopAllWorkers');
  await signIn(page);
  await worker.send('ServiceWorker.stopAllWorkers');
  await signOut(page);
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  await worker.detach();
});
