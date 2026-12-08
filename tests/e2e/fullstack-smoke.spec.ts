import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, password: string) {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('smoke-admin');
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

test('first login, admin operations, realtime delivery, audit download and logout', async ({
  page,
  browser,
  baseURL,
}) => {
  const temporaryPassword = process.env.FULLSTACK_TEMP_PASSWORD!;
  const password = 'Smoke-' + randomUUID();
  await login(page, temporaryPassword);
  await page.getByLabel('当前密码', { exact: true }).fill(temporaryPassword);
  await page.getByLabel('新密码', { exact: true }).fill(password);
  await page.getByLabel('确认新密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '确认修改' }).click();
  await expect(page.locator('header h1')).toHaveText('首页');
  await expect(page.locator('[data-chart="activity"]')).toBeVisible();

  // AI modified: verify lock persistence and the current password through the real API.
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '锁定屏幕', exact: true }).click();
  await page.reload();
  const lock = page.getByRole('dialog', { name: '屏幕已锁定' });
  await lock.getByLabel('当前密码').fill(temporaryPassword);
  await lock.getByRole('button', { name: '解锁', exact: true }).click();
  await expect(lock.getByRole('alert')).toHaveText('密码不正确，请重试。');
  await lock.getByLabel('当前密码').fill(password);
  await lock.getByRole('button', { name: '解锁', exact: true }).click();
  await expect(lock).toBeHidden();
  // AI modified: exercise the actual PostgreSQL scheduler and its persisted execution history.
  const jobsEndpoint = (url: URL) => url.pathname === '/api/jobs';
  await page.route(jobsEndpoint, (route) =>
    route.fulfill({ status: 503, json: { message: 'test outage' } }),
  );
  await page.goto('/system/jobs');
  await expect(page.getByRole('alert').filter({ hasText: '列表加载失败' })).toBeVisible();
  await page.unroute(jobsEndpoint);
  await page.getByRole('button', { name: '重试', exact: true }).click();
  const maintenanceJob = page.getByRole('row').filter({ hasText: 'cleanup_expired_sessions' });
  await maintenanceJob.getByRole('button', { name: /立即执行/ }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '立即执行', exact: true })
    .click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  const runsEndpoint = (url: URL) =>
    url.pathname.startsWith('/api/jobs/') && url.pathname.endsWith('/runs');
  await page.route(runsEndpoint, (route) =>
    route.fulfill({ status: 503, json: { message: 'test outage' } }),
  );
  await maintenanceJob.getByRole('button', { name: /执行记录/ }).click();
  const runsDrawer = page.getByRole('dialog');
  await expect(runsDrawer.getByRole('alert')).toBeVisible();
  await page.unroute(runsEndpoint);
  await runsDrawer.getByRole('button', { name: '重试', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('smoke-admin', { exact: true })).toBeVisible();
  await page.goto('/system/monitor');
  await expect(page.getByRole('heading', { name: 'PostgreSQL' })).toBeVisible();
  await expect(page.getByText('已连接', { exact: true })).toBeVisible();

  // AI modified: a failed first read must recover the saved watermark without reloading the workspace.
  await page.goto('/system/settings');
  const secondEditor = await page.context().newPage();
  await secondEditor.goto('/system/settings');
  await secondEditor.getByLabel('页脚文字').fill('并发保存的页脚');
  await page.getByLabel('站点简介').fill('并发保存的简介');
  await Promise.all(
    [page, secondEditor].map(async (editor) => {
      const response = editor.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === '/api/settings' && res.request().method() === 'PATCH',
      );
      await editor.getByRole('button', { name: '保存设置' }).click();
      expect((await response).status()).toBe(200);
    }),
  );
  await secondEditor.close();
  await page.reload();
  await expect(page.getByLabel('站点简介')).toHaveValue('并发保存的简介');
  await expect(page.getByLabel('页脚文字')).toHaveValue('并发保存的页脚');
  await page.getByRole('switch', { name: '显示工作区水印' }).click();
  await page.getByRole('button', { name: '保存设置' }).click();
  const watermark = page.locator('[data-slot="app-watermark"]');
  await expect(watermark).toBeVisible();
  const publicSettings = (url: URL) => url.pathname === '/api/settings/public';
  let failedReads = 0;
  await page.route(publicSettings, (route) => {
    failedReads++;
    return route.fulfill({ status: 503, json: { message: 'test outage' } });
  });
  await page.reload();
  await expect(page.getByRole('switch', { name: '显示工作区水印' })).toBeChecked();
  await expect.poll(() => failedReads).toBeGreaterThanOrEqual(2);
  await expect(watermark).toHaveCount(0);
  await page.unroute(publicSettings);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(watermark).toBeVisible();

  const missingUser = '/users/85c81634-2533-46fa-bedc-48fbe783b700';
  const missingUserApi = (url: URL) => url.pathname === '/api' + missingUser;
  await page.route(missingUserApi, (route) =>
    route.fulfill({ status: 404, json: { code: 'ROUTE_NOT_FOUND', message: 'Unavailable route' } }),
  );
  await page.goto('/system' + missingUser);
  await expect(page.getByRole('alert').filter({ hasText: '加载失败' })).toBeVisible();
  await page.unroute(missingUserApi);
  await page.getByRole('button', { name: '重试' }).click();
  await page.getByRole('link', { name: '返回用户列表' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'smoke-admin' })).toBeVisible();
  await page.goto('/system/roles');
  await page.getByRole('button', { name: /新增角色|新建角色/ }).click();
  await page.getByRole('combobox', { name: '数据范围' }).click();
  await expect(page.getByRole('option')).toHaveCount(5);
  for (const scope of ['全部数据', '本部门及子部门', '本部门', '仅本人', '自定义部门']) {
    await expect(page.getByRole('option', { name: scope, exact: true })).toBeVisible();
  }
  await page.getByRole('option', { name: '仅本人', exact: true }).click();
  await page.keyboard.press('Escape');

  await page.goto('/system/files');
  await page.getByRole('button', { name: '上传文件' }).click();
  const uploadInput = page.getByRole('dialog').locator('input[type="file"]');
  // Playwright can assign files to a disabled input before the effective upload policy arrives.
  await expect(uploadInput).toBeEnabled();
  await uploadInput.setInputFiles([
    { name: 'smoke.txt', mimeType: 'text/plain', buffer: Buffer.from('已验证真实文件内容') },
    {
      name: 'smoke.png',
      mimeType: 'image/png',
      buffer: await readFile('src/mocks/identity/fixtures/brand-banner.png'),
    },
    {
      name: 'smoke.pdf',
      mimeType: 'application/pdf',
      buffer: await readFile('src/mocks/identity/fixtures/architecture.pdf'),
    },
  ]);
  await expect(page.getByRole('dialog')).toBeHidden();
  const file = page.getByRole('row').filter({ hasText: 'smoke.txt' });
  await expect(file).toBeVisible();
  await file.getByRole('button', { name: /预览/ }).click();
  await expect(page.getByRole('dialog').locator('pre')).toHaveText('已验证真实文件内容');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '预览 smoke.png' }).click();
  const image = page.getByRole('img', { name: 'smoke.png' });
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '预览 smoke.pdf' }).click();
  await expect(page.getByRole('dialog').locator('iframe')).toHaveAttribute('src', /^blob:/);
  await expect(page.getByRole('link', { name: '在新窗口打开 PDF' })).toBeVisible();
  await page.keyboard.press('Escape');

  // AI modified: an independent browser session must receive the event before the 60-second polling interval.
  const recipient = await browser.newContext({ baseURL, locale: 'zh-CN' });
  try {
    const inbox = await recipient.newPage();
    const connected = inbox.waitForResponse(
      (r) => r.url().includes('/api/notifications/stream?') && r.status() === 200,
    );
    await login(inbox, password);
    await connected;
    const badge = inbox.getByTestId('notifications-badge');
    const initialCount = (await badge.count()) ? Number(await badge.textContent()) : 0;
    await page.goto('/system/announcements');
    await page.getByRole('button', { name: '发布公告' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('公告标题').fill('全栈验收公告');
    await form.getByLabel('公告内容').fill('验证第二个会话即时收到公告。');
    await form.getByRole('button', { name: '保存' }).click();
    await expect(form).toBeHidden();
    await expect(badge).toHaveText(String(initialCount + 1), { timeout: 10000 });
  } finally {
    await recipient.close();
  }
  await page.goto('/system/audit-logs');
  await page.getByPlaceholder('搜索操作人、目标对象或 IP').fill('全栈验收公告');
  await page.getByRole('button', { name: /^查询$|^搜索$/ }).click();
  await expect(page.locator('tbody tr').filter({ hasText: '全栈验收公告' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出筛选结果 (CSV)' }).click();
  const csv = await readFile((await (await download).path())!, 'utf8');
  expect(csv).toContain('全栈验收公告');
  expect(csv).not.toContain('auth.login');
  // AI modified: issue the recovery credential through the profile, then consume it through the public login page.
  await page.goto('/profile?tab=security');
  const factors = page.getByRole('region', { name: '账号安全' });
  await factors.getByRole('button', { name: '生成恢复码' }).click();
  await factors.getByLabel('当前密码').fill(password);
  await factors.getByRole('button', { name: '确认', exact: true }).click();
  await expect(factors.getByRole('button', { name: '我已保存恢复码' })).toBeVisible();
  const recoveryCode = await factors.locator('code').innerText();
  expect(recoveryCode).toMatch(/^[0-9a-f]{48}$/);
  await factors.getByRole('button', { name: '我已保存恢复码' }).click();
  await expect(factors.locator('code')).toHaveCount(0);
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole('button', { name: '忘记密码？' }).click();
  await page.getByRole('button', { name: '使用一次性恢复码' }).click();
  const reset = page.getByRole('dialog', { name: '找回密码' });
  const recoveredPassword = 'Reset-' + randomUUID() + '8';
  await reset.getByLabel('用户名', { exact: true }).fill('smoke-admin');
  await reset.getByLabel('一次性恢复码', { exact: true }).fill(recoveryCode);
  await reset.getByLabel('新密码', { exact: true }).fill(recoveredPassword);
  await reset.getByLabel('确认新密码', { exact: true }).fill(recoveredPassword);
  await reset.getByRole('button', { name: '确认', exact: true }).click();
  await expect(reset).toBeHidden();
  await login(page, recoveredPassword);
  await expect(page).toHaveURL(/\/$/);
});
