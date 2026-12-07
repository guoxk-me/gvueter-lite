import { expect, test, type Page } from '@playwright/test';
import type { WebMcpRegisteredTool, WebMcpToolResult } from '../../src/types/webmcp.js';

test.use({ launchOptions: { args: ['--enable-features=WebMCP'] } });

declare global {
  interface Window {
    webMcpTestTools: Map<string, WebMcpRegisteredTool>;
  }
}

async function login(page: Page) {
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible();
}

function call(page: Page, name: string, input: Record<string, unknown> = {}) {
  return page.evaluate(
    ({ name, input }) => window.webMcpTestTools.get('gvueter_' + name)!.execute(input),
    { name, input },
  );
}

test('tools follow login, API permissions, page activation, preferences, lock and logout', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const tools = new Map<string, WebMcpRegisteredTool>();
    window.webMcpTestTools = tools;
    Object.defineProperty(document, 'modelContext', {
      value: {
        registerTool(tool: WebMcpRegisteredTool, { signal }: { signal: AbortSignal }) {
          if (tools.has(tool.name)) throw new Error('Duplicate tool registration');
          tools.set(tool.name, tool);
          signal.addEventListener('abort', () => tools.delete(tool.name));
          return Promise.resolve();
        },
      },
    });
  });
  const names = () => page.evaluate(() => [...window.webMcpTestTools.keys()].sort());
  const publicTools = ['gvueter_get_app_context', 'gvueter_set_display_preferences'];
  await page.goto('/login?token=private-test-marker');
  await expect.poll(names).toEqual(publicTools);
  const guest = await call(page, 'get_app_context');
  expect(guest.structuredContent).toMatchObject({
    authenticated: false,
    route: { path: '/login' },
  });
  expect(JSON.stringify(guest)).not.toContain('private-test-marker');
  await login(page);
  await expect.poll(names).toContain('gvueter_list_users');
  expect((await call(page, 'list_users', { pageSize: 1 })).structuredContent?.records).toHaveLength(
    1,
  );
  expect(
    (await call(page, 'get_dashboard_overview')).structuredContent?.activityTrend,
  ).toHaveLength(7);
  expect((await call(page, 'get_dashboard_overview', { days: 15 })).isError).toBe(true);
  for (const [name, input] of [
    ['list_notifications', { status: 'unread' }],
    ['get_unread_notification_count', {}],
    ['get_user', { id: 'admin' }],
    ['list_roles', {}],
    ['list_departments', {}],
    ['list_department_members', { departmentId: 'dept-hq' }],
    ['list_audit_logs', {}],
    ['list_sessions', {}],
    ['list_dict_types', {}],
    ['list_dict_items', { dictTypeId: 'dict-type-notice' }],
    ['list_scheduled_jobs', {}],
    ['get_system_monitor', {}],
  ] as const) {
    const result = await call(page, name, input);
    expect(result.isError, name + ' ' + result.content[0]?.text).toBeUndefined();
    expect(result.content[0]?.text).toBeTruthy();
  }
  const pages = (await call(page, 'list_accessible_pages', { group: 'system', keyword: 'users' }))
    .structuredContent?.pages;
  expect(pages).toContainEqual(expect.objectContaining({ name: 'users', path: '/system/users' }));
  expect((await call(page, 'navigate_to_page', { name: 'users' })).structuredContent?.path).toBe(
    '/system/users',
  );
  await expect.poll(names).toContain('gvueter_users_page_state');
  expect((await call(page, 'users_page_state')).structuredContent).toMatchObject({
    selectedIds: [],
    drawerOpen: false,
  });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await tabs.locator('[data-tab-name="home"]').click();
  await expect.poll(names).not.toContain('gvueter_users_page_state');
  await tabs.locator('[data-tab-name="users"]').click();
  await expect.poll(names).toContain('gvueter_users_page_state');
  await call(page, 'set_display_preferences', { colorMode: 'dark', locale: 'en-US' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  await expect(page.getByRole('heading', { name: 'Users', exact: true }).first()).toBeVisible();
  await call(page, 'set_display_preferences', { locale: 'zh-CN' });
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '锁定屏幕', exact: true }).click();
  await expect.poll(names).toEqual([]);
  const lock = page.getByRole('dialog', { name: '屏幕已锁定' });
  await lock.getByLabel('当前密码').fill('123456');
  await lock.getByRole('button', { name: '解锁', exact: true }).click();
  await expect.poll(names).toContain('gvueter_users_page_state');
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect.poll(names).toEqual(publicTools);
});

test('unsupported browsers load the application without downloading the tool catalog', async ({
  page,
}) => {
  const errors: string[] = [];
  const catalogRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // A signed-out session probe returns 401 before the login form is shown.
    if (message.location().url.endsWith('/_mock/auth/session') && message.text().includes('401'))
      return;
    errors.push(message.text());
  });
  page.on('request', (request) => {
    if (request.url().includes('/features/webmcp/')) catalogRequests.push(request.url());
  });
  await page.addInitScript(() => {
    for (const owner of [document, navigator])
      Object.defineProperty(owner, 'modelContext', { value: undefined });
  });
  await page.goto('/login');
  await login(page);
  expect(catalogRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('native WebMCP', () => {
  test('discovers and executes with the Chromium host', async ({ page }) => {
    await page.goto('/login');
    const hasHost = await page.evaluate(() =>
      Boolean(document.modelContext && 'getTools' in document.modelContext),
    );
    test.skip(!hasHost, 'This Chromium build does not provide native discovery.');
    const execute = (name: string) =>
      page.evaluate(async (name) => {
        type NativeTool = { name: string };
        const host = document.modelContext as unknown as {
          getTools(): Promise<NativeTool[]>;
          executeTool(tool: NativeTool, input: object): Promise<string>;
        };
        const tool = (await host.getTools()).find((tool) => tool.name === name);
        if (!tool) return null;
        return JSON.parse(await host.executeTool(tool, {})) as WebMcpToolResult;
      }, name);
    await expect
      .poll(
        async () => (await execute('gvueter_get_app_context'))?.structuredContent?.authenticated,
      )
      .toBe(false);
    await login(page);
    await expect
      .poll(async () => (await execute('gvueter_get_dashboard_overview'))?.structuredContent?.scope)
      .toBe('global');
  });
});
