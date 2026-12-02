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

test('screen lock verifies the account password, preserves the form and survives a tab reload', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page);
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '个人资料', exact: true }).click();
  const form = page.getByLabel('显示名称', { exact: true });
  await expect(form).toBeVisible();
  // Put the profile between two history entries so both directions can be exercised while locked.
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '用户管理', exact: true })
    .click();
  await expect(page).toHaveURL(/\/system\/users$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/profile$/);
  await form.fill('尚未提交的显示名');
  const lock = async () => {
    await page.getByRole('button', { name: /个人信息：/ }).click();
    await page.getByRole('button', { name: '锁定屏幕', exact: true }).click();
  };
  await lock();
  const dialog = page.getByRole('dialog', { name: '屏幕已锁定' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  const title = await page.title();
  for (const direction of [-1, 1]) {
    await page.evaluate(
      (delta) =>
        new Promise<void>((resolve) => {
          // A rejected popstate schedules another popstate to restore the original history position.
          window.addEventListener(
            'popstate',
            () => {
              window.addEventListener('popstate', () => resolve(), { once: true });
            },
            { once: true },
          );
          history.go(delta);
        }),
      direction,
    );
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('main')).toBeHidden();
  await expect(page.locator('[data-slot="dialog-content"]:visible')).toHaveCount(0);
  await page.emulateMedia({ media: 'screen' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await dialog.getByLabel('当前密码').fill('incorrect');
  await dialog.getByRole('button', { name: '解锁', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('密码不正确，请重试。');
  await dialog.getByLabel('当前密码').fill('123456');
  await dialog.getByRole('button', { name: '解锁', exact: true }).click();
  await expect(form).toHaveValue('尚未提交的显示名');
  await lock();
  await page.reload();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '切换账号' }).click();
  await dialog.getByRole('button', { name: '退出登录' }).click();
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  // AI modified: a confirmed lock-screen exit also discards previously open pages for this account.
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(sessionStorage).filter((key) => /^gvueter\.(tabs|recent-pages)\.v1:/.test(key)),
      ),
    )
    .toEqual([]);
  await page.goto('/login');
  await signIn(page);
  await expect(
    page.getByRole('navigation', { name: '已打开的页面' }).getByRole('link'),
  ).toHaveCount(1);
});

test('failed screen verification at the account limit returns to sign-in and preserves the lockout', async ({
  page,
}) => {
  await page.goto('/profile');
  await signIn(page);
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '锁定屏幕', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '屏幕已锁定' });
  for (let attempt = 1; attempt <= 5; attempt++) {
    const response = page.waitForResponse((reply) =>
      reply.url().endsWith('/api/auth/verify-password'),
    );
    await dialog.getByLabel('当前密码').fill('incorrect');
    await dialog.getByRole('button', { name: '解锁', exact: true }).click();
    expect((await response).status()).toBe(attempt === 5 ? 429 : 401);
  }
  await expect(page.getByRole('heading', { name: '登录', exact: true })).toBeVisible();
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  const denied = page.waitForResponse((reply) => reply.url().endsWith('/_mock/auth/login'));
  await page.getByRole('button', { name: '登录', exact: true }).click();
  expect((await denied).status()).toBe(429);
});

test('site watermark follows saves across open tabs and survives reload', async ({
  page,
  context,
}) => {
  await page.goto('/system/settings');
  await signIn(page);
  const workspace = await context.newPage();
  await workspace.goto('/profile');
  await expect(workspace.getByLabel('显示名称', { exact: true })).toBeVisible();
  const otherLayer = workspace.locator('[data-slot="app-watermark"]');
  await expect(otherLayer).toHaveCount(0);
  const enabled = page.getByRole('switch', { name: '显示工作区水印' });
  const layer = page.locator('[data-slot="app-watermark"]');
  await expect(layer).toHaveCount(0);
  await enabled.click();
  await page.getByLabel('水印附加文字').fill('QA Internal');
  const saved = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === '/api/settings' && r.request().method() === 'PUT' && r.ok(),
  );
  await page.getByRole('button', { name: /保存/ }).click();
  await saved;
  await expect(layer).toBeVisible();
  await expect(otherLayer).toBeVisible();
  await expect(layer).toHaveCSS('pointer-events', 'none');
  await layer.evaluate((node) => node.remove());
  await expect(layer).toBeVisible();
  await page.reload();
  await expect(layer).toBeVisible();
  await enabled.click();
  await page.getByRole('button', { name: /保存/ }).click();
  await expect(layer).toHaveCount(0);
  await expect(otherLayer).toHaveCount(0);
});
