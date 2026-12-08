import { test, expect, type Page } from '@playwright/test';
// AI modified: these scenarios open multiple sessions and wait for the real lazy-loaded shell.
test.describe.configure({ timeout: 60_000 });
async function login(page: Page, user = 'admin', password = '123456') {
  if (new URL(page.url()).pathname !== '/login') await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill(user);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/', { timeout: 15_000 });
  await expect(page.locator('header h1')).toHaveText('首页');
}
test('a failed tab keeps navigation mounted and can be retried', async ({ page }) => {
  await login(page);
  await page.evaluate(async () => {
    const root = document.querySelector('#app') as HTMLElement & { __vue_app__: import('vue').App };
    const router = root.__vue_app__.config.globalProperties.$router;
    let failed = false;
    router.addRoute({
      path: '/fixture-error',
      name: 'fixture-error',
      component: {
        setup() {
          if (!failed) {
            failed = true;
            throw Error('Fixture render error');
          }
          return () => 'Recovered editor';
        },
      },
    });
    await router.push('/fixture-error');
  });
  await expect(page.getByRole('alert').filter({ hasText: '页面显示异常' })).toBeVisible();
  await expect(page.locator('#app-sidebar')).toBeVisible();
  await page.getByRole('button', { name: '重试加载' }).click();
  await expect(page.getByText('Recovered editor')).toBeVisible();
});
test('security panel confirms unlock and preserves the failure history', async ({ page }) => {
  await login(page);
  await page.goto('/system/login-security');
  const account = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: '立即解锁' }) })
    .first();
  await expect(account).toContainText('chen.mo');
  await account.getByRole('button', { name: '立即解锁' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '立即解锁' }).click();
  await expect(page.getByText('最近没有失败账号')).toBeVisible();
  await expect(page.getByText('chen.mo', { exact: true }).first()).toBeVisible();
});
test('custom scope requires a department and is applied to the demo operator', async ({ page }) => {
  await login(page);
  await page.goto('/system/roles');
  const row = page.getByRole('row').filter({ hasText: '业务专员' });
  await row.getByRole('button', { name: /编辑/ }).click();
  const drawer = page.getByRole('dialog');
  const picker = drawer.getByRole('combobox', { name: '数据范围' });
  await picker.click();
  await page.getByRole('option', { name: '自定义部门' }).click();
  await expect(drawer.getByText('所选部门', { exact: true }).first()).toBeVisible();
  await drawer
    .getByRole('button', { name: /保存|提交/ })
    .last()
    .click();
  await expect(drawer.getByText('请至少选择一个部门')).toBeVisible();
  await drawer.getByLabel('所选部门').click();
  const tree = page.locator('[data-tree-select-popup]');
  await tree.getByRole('combobox').fill('研发中心');
  await tree.getByRole('option', { name: '研发中心' }).click();
  await page.keyboard.press('Escape');
  await drawer
    .getByRole('button', { name: /保存|提交/ })
    .last()
    .click();
  await expect(row).toContainText('自定义部门 (1)');
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/login');
  await expect(page.getByLabel('用户名', { exact: true })).toBeVisible();
  await page.reload();
  await login(page, 'lin.wei', 'demo-only');
  await expect(page.getByText('自定义部门', { exact: true }).first()).toBeVisible();
});

for (const mode of ['all', 'dept_and_sub', 'dept', 'self', 'custom'] as const) {
  test('directory role filters all four resource lists with scope ' + mode, async ({ page }) => {
    await login(page);
    const granted = await page.evaluate(async (dataScope) => {
      const session = (await (await fetch('/_mock/auth/session')).json()).data;
      const reply = await fetch('/api/roles/role-operator', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Context': session.authContext },
        body: JSON.stringify({
          dataScope,
          customDeptIds: dataScope === 'custom' ? ['dept-eng'] : [],
          permissions: ['read:Department', 'read:AuditLog', 'manage:File', 'manage:Announcement'],
        }),
      });
      return reply.status;
    }, mode);
    expect(granted).toBe(200);
    await page.getByRole('button', { name: /个人信息：/ }).click();
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/login');
    await login(page, 'lin.wei', 'demo-only');
    const observed = await page.evaluate(async () => {
      const session = (await (await fetch('/_mock/auth/session')).json()).data;
      const headers = { 'X-Auth-Context': session.authContext };
      async function read(path: string) {
        const reply = await fetch('/api/' + path, { headers });
        if (!reply.ok) throw Error(path + ' ' + reply.status);
        return (await reply.json()).data;
      }
      const [departments, audit, files, announcements] = await Promise.all(
        ['departments/tree', 'audit-logs', 'files', 'admin/announcements'].map(read),
      );
      const remove = await fetch('/api/files/file-starter-doc', { method: 'DELETE', headers });
      return {
        scope: session.user.dataScope,
        root: departments[0]?.id,
        adminEvents: audit.records.some(
          (row: { actorUserId: string }) => row.actorUserId === 'admin',
        ),
        fileCount: files.records.length,
        announcements: announcements.records.length,
        deleteStatus: remove.status,
      };
    });
    expect(observed.scope).toBe(mode);
    expect(observed.root).toBe(
      mode === 'all' ? 'dept-hq' : mode === 'custom' ? 'dept-eng' : 'dept-product',
    );
    expect(observed.adminEvents).toBe(mode === 'all');
    expect(observed.fileCount > 0).toBe(mode === 'all');
    expect(observed.announcements > 0).toBe(mode === 'all');
    expect(observed.deleteStatus).toBe(mode === 'all' ? 200 : 403);
  });
}

test('a locked account can sign in with its original password immediately after an administrator unlocks it', async ({
  page,
}) => {
  await login(page);
  await page.goto('/system/login-security');
  await expect(page.getByRole('button', { name: '立即解锁' }).first()).toBeVisible();
  const attempts = await page.evaluate(async () => {
    const session = (await (await fetch('/_mock/auth/session')).json()).data;
    const overview = (
      await (
        await fetch('/api/security/login-overview', {
          headers: { 'X-Auth-Context': session.authContext },
        })
      ).json()
    ).data;
    const responses: number[] = [];
    for (let i = 0; i <= overview.threshold; i++) {
      const reply = await fetch('/_mock/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'lin.wei', password: 'incorrect', remember: false }),
      });
      responses.push(reply.status);
    }
    return responses;
  });
  expect(attempts.slice(0, -1)).toEqual(Array(attempts.length - 1).fill(401));
  expect(attempts.at(-1)).toBe(429);
  await page.reload();
  const row = page
    .getByRole('row')
    .filter({ hasText: 'lin.wei' })
    .filter({ has: page.getByRole('button', { name: '立即解锁' }) });
  await row.getByRole('button', { name: '立即解锁' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '立即解锁' }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/login');
  await login(page, 'lin.wei', 'demo-only');
});

test('monitor refreshes a privileged snapshot and pauses polling when inactive', async ({
  page,
}) => {
  await page.clock.install();
  const snapshots: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/system/monitor')) snapshots.push(request.url());
  });
  await page.goto('/system/monitor');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '运行环境' })).toBeVisible();
  const captured = page.waitForResponse(
    (response) => response.url().endsWith('/api/system/monitor') && response.ok(),
  );
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await captured;
  const polling = page.getByRole('switch', { name: '每 15 秒刷新' });
  await polling.click();
  await expect(polling).toBeChecked();
  const afterManualRefresh = snapshots.length;
  await page.clock.fastForward(16_000);
  await expect.poll(() => snapshots.length).toBeGreaterThan(afterManualRefresh);
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '锁定屏幕', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '屏幕已锁定' });
  await expect(dialog).toBeVisible();
  const beforeLockedInterval = snapshots.length;
  await page.clock.fastForward(31_000);
  expect(snapshots).toHaveLength(beforeLockedInterval);
  await dialog.getByLabel('当前密码').fill('123456');
  await dialog.getByRole('button', { name: '解锁', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.clock.fastForward(16_000);
  await expect.poll(() => snapshots.length).toBeGreaterThan(beforeLockedInterval);
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await tabs.getByRole('link', { name: '首页', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/');
  const beforeInactiveInterval = snapshots.length;
  await page.clock.fastForward(16_000);
  expect(snapshots).toHaveLength(beforeInactiveInterval);
});

test('locking login security suspends overview and header polling', async ({ page }) => {
  await login(page);
  await page.clock.install();
  await page.goto('/system/login-security');
  const reads: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (['/api/security/login-overview', '/api/notifications/unread-count'].includes(path))
      reads.push(path);
  });
  await expect(page.getByText('chen.mo', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '锁定屏幕', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '屏幕已锁定' });
  await expect(dialog).toBeVisible();
  reads.length = 0;
  await page.clock.fastForward(65_000);
  expect(reads).toEqual([]);
  await dialog.getByLabel('当前密码').fill('123456');
  await dialog.getByRole('button', { name: '解锁', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.clock.fastForward(65_000);
  await expect
    .poll(() => reads)
    .toEqual(
      expect.arrayContaining(['/api/security/login-overview', '/api/notifications/unread-count']),
    );
});

test('Escape restores the dictionary workspace with its inline listbox', async ({ page }) => {
  await login(page);
  await page.goto('/system/dicts');
  await expect(page.getByRole('listbox').first()).toBeVisible();
  const maximize = page.getByRole('button', { name: '最大化内容区' });
  await maximize.click();
  await page.getByRole('button', { name: '退出内容全屏' }).press('Escape');
  await expect(maximize).toBeFocused();
});

test('pending notices open the matching account notice and clear the unread filter', async ({
  page,
}) => {
  await login(page);
  const unread = page.getByRole('heading', { name: '待阅读通知' }).locator('..');
  const link = unread.getByRole('link').first();
  const title = await link.innerText();
  await link.click();
  await expect(page).toHaveURL(/\/notifications\?notice=/);
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('heading', { name: title })).toBeVisible();
  await detail.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await page.getByRole('tab', { name: /未读/ }).click();
  await expect(page.getByRole('row').filter({ hasText: title })).toHaveCount(0);
  await page.getByRole('navigation', { name: '已打开的页面' }).locator('a[href="/"]').click();
  await expect(unread.getByText('所有通知均已读。')).toBeVisible();
});

test('read-only project actions explain restricted deletion and hide importing', async ({
  page,
}) => {
  await login(page, 'lin.wei', 'demo-only');
  await page.goto('/components/tables');
  const row = page.locator('tr[data-row-id="PRJ-001"]');
  await expect(row).toBeVisible();
  await expect(page.getByRole('button', { name: /导入/ })).toHaveCount(0);
  const reason = row.locator('[tabindex="0"][aria-disabled="true"]');
  await reason.focus();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await expect(row.getByRole('button', { name: /删除/ })).toBeDisabled();
});

test('server error retry returns to a validated local page', async ({ page }) => {
  await login(page);
  await page.goto('/500?retry=/system/users');
  await expect(page.getByRole('alert')).toContainText('500');
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/users$/);
});
