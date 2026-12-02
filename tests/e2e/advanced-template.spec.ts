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
