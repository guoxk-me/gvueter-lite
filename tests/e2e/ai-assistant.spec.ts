import { expect, test, type Page } from '@playwright/test';
const filter = '筛选已启用的业务专员，并打开用户列表';
const draft = '参考林微的角色，为张三起草账号 zhang.san';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const toolbar = (page: Page) => page.locator('header').getByRole('button', { name: 'AI 助手' });
const sidebar = (page: Page) =>
  page.locator('#app-sidebar').getByRole('button', { name: 'AI 助手' });
const input = (page: Page) => page.getByPlaceholder('描述任务，Enter 发送');
const live = (page: Page) => page.locator('.ai-markdown[aria-busy=true]');

async function login(page: Page, admin = true) {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill(admin ? 'admin' : 'lin.wei');
  await page.getByLabel('密码', { exact: true }).fill(admin ? '123456' : 'demo-only');
  await button(page, '登录').click();
  await expect(page.locator('header h1')).toHaveText('首页');
}
async function send(page: Page, goal: string) {
  await input(page).fill(goal);
  await button(page, '发送').click();
}

// AI modified: verify both the streamed narrative and the actual table query in the workspace.
test('streams results, applies filters and recalls a task', async ({ page }) => {
  await login(page);
  await toolbar(page).click();
  await button(page, filter).click();
  await button(page, '发送').click();
  await expect(live(page)).toContainText('共找到');
  await expect(input(page)).toBeEnabled();
  await expect(page.locator('.ai-markdown')).toContainText('林微');
  await expect(page).toHaveURL(/\/system\/users$/);
  await page.keyboard.press('Escape');
  await expect(toolbar(page)).toBeFocused();
  await expect(page.locator('tbody tr').filter({ hasText: 'lin.wei' })).toBeVisible();
  await expect(page.locator('tbody tr').filter({ hasText: '系统管理员' })).toHaveCount(0);
  await page.keyboard.press('Control+j');
  await button(page, '会话与任务记录').click();
  await page.getByRole('tab', { name: '历史任务' }).click();
  await button(page, '照这个再做一次').click();
  await expect(input(page)).toHaveValue(/^参考任务 #/);
});

test('restores a draft approval and only creates the user after manual save', async ({ page }) => {
  let writes = 0;
  page.on('request', (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/users') writes++;
  });
  await login(page);
  await toolbar(page).click();
  await send(page, draft);
  await expect(page.getByText('张三 (zhang.san) · 业务专员')).toBeVisible();
  await page.reload();
  await expect(sidebar(page)).toHaveAttribute('aria-description', '待确认');
  await toolbar(page).click();
  await button(page, '继续').click();
  await button(page, '确认草稿').click();
  await button(page, '打开新增表单').click();
  const drawer = page.getByRole('dialog', { name: '新增用户' });
  await expect(drawer.getByLabel('用户名')).toHaveValue('zhang.san');
  await expect(drawer.getByLabel('姓名')).toHaveValue('张三');
  await expect(drawer).toContainText('业务专员');
  expect(writes).toBe(0);
  await drawer.getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('dialog', { name: /临时密码/ })).toBeVisible();
  expect(writes).toBe(1);
});

test('cancels streaming and rejects a proposal without opening the user editor', async ({
  page,
}) => {
  await login(page);
  await toolbar(page).click();
  await send(page, draft);
  await expect(live(page)).toContainText('已核对');
  await button(page, '停止').click();
  await expect(page.getByText('已停止', { exact: true })).toBeVisible();
  await expect(page.locator('.ai-markdown')).toContainText('已核对');
  await page.reload();
  await toolbar(page).click();
  await expect(page.locator('.ai-markdown')).toContainText('已核对');
  await expect(page.getByText('已停止', { exact: true })).toBeVisible();
  await expect(button(page, '确认草稿')).toHaveCount(0);
  await send(page, draft);
  await button(page, '拒绝').click();
  await expect(page.getByText('已拒绝，未创建账号。')).toBeVisible();
  await expect(button(page, '打开新增表单')).toHaveCount(0);
});

test('skips assistant requests for an account without AI permission', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/ai/')) calls.push(req.url());
  });
  await login(page, false);
  await expect(button(page, 'AI 助手')).toHaveCount(0);
  await page.keyboard.press('Control+j');
  await expect(input(page)).toHaveCount(0);
  await button(page, '搜索菜单').click();
  await page.getByRole('combobox', { name: '菜单名称' }).fill('AI');
  await expect(page.getByRole('option', { name: 'AI 助手' })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 360, height: 760 }, hasTouch: true });
  test('keeps the read-only mode usable by keyboard and touch', async ({ page }) => {
    await login(page);
    const menu = button(page, '打开导航菜单');
    await menu.tap();
    await expect(sidebar(page)).toBeVisible();
    expect((await sidebar(page).boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await expect(sidebar(page).locator('kbd')).toBeHidden();
    await sidebar(page).tap();
    await expect(input(page)).toBeVisible();
    await expect(page.locator('#mobile-navigation')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await toolbar(page).tap();
    const mode = page.getByRole('combobox', { name: '操作模式' });
    await mode.tap();
    const option = page.getByRole('option', { name: '只读' });
    await expect(option).toBeVisible();
    expect((await option.boundingBox())?.height).toBeGreaterThanOrEqual(40);
    await option.tap();
    await send(page, draft);
    await expect(page.getByText(/只读模式不会准备/)).toBeVisible();
    await expect(button(page, '确认草稿')).toHaveCount(0);
    await expect(mode).toBeEnabled();
    await mode.focus();
    await page.keyboard.press('Enter');
    await expect(option).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('option', { name: '执行' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(mode).toHaveText('执行');
    expect(
      await page.getByRole('dialog').evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
    ).toBe(true);
  });
});

test('revises a username, rejects duplicates and never proposes a password reset', async ({
  page,
}) => {
  await login(page);
  await toolbar(page).click();
  await send(page, draft.replace('zhang.san', 'lin.wei'));
  await expect(page.getByText('用户名已存在，请换一个用户名。')).toBeVisible();
  await expect(input(page)).toBeEnabled();
  await send(page, draft);
  await button(page, '修改').click();
  await page.getByPlaceholder('描述需要修改的内容').fill('用户名改为 san.zhang');
  await button(page, '重新拟定').click();
  await expect(page.getByText('张三 (san.zhang) · 业务专员')).toBeVisible();
  await button(page, '拒绝').click();
  await expect(input(page)).toBeEnabled();
  await send(page, '请重置林微的密码');
  await expect(page.getByText(/助手不执行删除、改密或授权操作/)).toBeVisible();
  await expect(button(page, '确认草稿')).toHaveCount(0);
});

test.describe('English assistant', () => {
  test.use({
    locale: 'en-US',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    viewport: { width: 375, height: 720 },
  });
  test('shows a static caret in dark mode and keeps the draft readable', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username', { exact: true }).fill('admin');
    await page.getByLabel('Password', { exact: true }).fill('123456');
    await button(page, 'Sign in').click();
    await button(page, 'AI assistant').click();
    await button(
      page,
      'Draft an account for Zhang San (zhang.san) with the same role as Lin Wei',
    ).click();
    await button(page, 'Send').click();
    await expect(live(page)).toContainText('Check');
    expect(
      await live(page).evaluate(
        (el) => getComputedStyle(el.lastElementChild!, '::after').animationName,
      ),
    ).toBe('none');
    await expect(button(page, 'Confirm draft')).toBeInViewport();
    expect(
      await page.getByRole('dialog').evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
    ).toBe(true);
  });
});

// AI modified: launchers are actions, so the active page, tabs and unsent draft must survive a round trip.
test('shares the assistant across sidebar, search, toolbar and shortcut without navigating', async ({
  page,
}) => {
  await login(page);
  const rail = sidebar(page);
  await expect(rail).toBeVisible();
  await expect(rail.locator('kbd')).toHaveText(/^(⌘|Ctrl) J$/);
  expect(await rail.evaluate((node) => node.previousElementSibling?.getAttribute('href'))).toBe(
    '/',
  );
  await page.locator('#app-sidebar').getByRole('link', { name: '用户管理' }).click();
  await expect(page).toHaveURL(/\/system\/users$/);
  const tabs = page.getByRole('navigation', { name: '已打开的页面' }).getByRole('link');
  await expect(tabs).toHaveCount(2);
  await rail.click();
  await input(page).fill('保留未发出的任务');
  await page.keyboard.press('Escape');
  await expect(rail).toBeFocused();

  const search = button(page, '搜索菜单');
  await search.press('ControlOrMeta+k');
  const query = page.getByRole('combobox', { name: '菜单名称' });
  await query.fill('AI');
  await expect(page.getByRole('option', { selected: true })).toHaveText('AI 助手');
  await query.press('Enter');
  await expect(input(page)).toHaveValue('保留未发出的任务');
  await expect(page.getByRole('complementary', { name: 'AI 助手' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();

  await toolbar(page).click();
  await expect(input(page)).toHaveValue('保留未发出的任务');
  await page.keyboard.press('Escape');
  await expect(toolbar(page)).toBeFocused();
  await page.keyboard.press('Control+j');
  await expect(input(page)).toHaveValue('保留未发出的任务');
  await page.keyboard.press('Escape');
  await expect(toolbar(page)).toBeFocused();
  await expect(page).toHaveURL(/\/system\/users$/);
  await expect(tabs).toHaveCount(2);
  await button(page, '折叠侧栏').click();
  await rail.hover();
  await expect(page.getByRole('tooltip')).toContainText('AI 助手');
  await rail.click();
  await expect(input(page)).toHaveValue('保留未发出的任务');
});

test('keeps streaming while dismissed and waits for an explicit decision', async ({ page }) => {
  await login(page);
  await sidebar(page).click();
  await send(page, draft);
  await expect(page.locator('.ai-markdown[aria-busy="true"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sidebar(page)).toBeFocused();
  await expect(sidebar(page)).toHaveAttribute('data-ai-activity', 'running');
  await expect(sidebar(page)).toHaveAttribute('aria-description', '待确认');
  await expect(toolbar(page)).toHaveAttribute('data-ai-activity', 'approval');
  await toolbar(page).click();
  await expect(button(page, '确认草稿')).toBeInViewport();
  await button(page, '拒绝').click();
  await expect(input(page)).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(sidebar(page)).toHaveAttribute('data-ai-activity', 'idle');
  await expect(toolbar(page)).not.toHaveAttribute('aria-description');
});

// AI modified: exercise the panel beside a real table, including translations and compact layouts.
test('resizes the dock, remembers the width and keeps row actions on one line', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await login(page);
  await page.goto('/system/users');
  const groups = page.locator('td [data-slot="table-row-actions"]');
  await expect(groups.first()).toBeVisible();
  const checkActions = async () => {
    await expect
      .poll(() =>
        groups.evaluateAll(
          (nodes) =>
            nodes.length > 0 &&
            nodes.every((group) => {
              const cell = group.closest('td')!.getBoundingClientRect();
              const buttons = [...group.querySelectorAll('button')].map((button) =>
                button.getBoundingClientRect(),
              );
              return buttons.every(
                (button) =>
                  Math.abs(button.top - buttons[0]!.top) < 1 &&
                  button.left >= cell.left - 1 &&
                  button.right <= cell.right + 1,
              );
            }),
        ),
      )
      .toBe(true);
  };
  await checkActions();
  await toolbar(page).click();
  const dock = page.getByRole('complementary', { name: 'AI 助手' });
  const separator = page.getByRole('separator', { name: '调整 AI 助手宽度' });
  await expect(separator).toHaveAttribute('aria-valuenow', '420');
  await separator.press('ArrowLeft');
  await expect(separator).toHaveAttribute('aria-valuenow', '444');
  await separator.hover();
  const bar = (await separator.boundingBox())!;
  await page.mouse.move(bar.x + 3, bar.y + 60);
  await page.mouse.down();
  await page.mouse.move(bar.x - 33, bar.y + 60);
  await page.mouse.up();
  await expect(separator).toHaveAttribute('aria-valuenow', '480');
  await button(page, '宽屏展开').click();
  await expect(separator).toHaveAttribute('aria-valuenow', '680');
  await separator.hover();
  await expect
    .poll(async () =>
      page.locator('#main-content').evaluate((element) => element.getBoundingClientRect().right),
    )
    .toBeLessThanOrEqual((await dock.boundingBox())!.x + 1);
  await checkActions();
  await button(page, '还原宽度').click();
  await page.reload();
  await toolbar(page).click();
  await expect(separator).toHaveAttribute('aria-valuenow', '480');
  await input(page).fill('跨屏幕保留草稿');
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole('dialog', { name: 'AI 助手' })).toBeVisible();
  await expect(input(page)).toHaveValue('跨屏幕保留草稿');
  await page.setViewportSize({ width: 1440, height: 850 });
  await expect(dock).toBeVisible();
  await expect(input(page)).toHaveValue('跨屏幕保留草稿');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await button(page, '切换为 English').click();
  await expect(page.getByRole('complementary', { name: 'AI assistant' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Mode', exact: true })).toHaveText('Execute');
  await expect
    .poll(() => page.locator('[data-ai-panel] textarea').evaluate((field) => field.clientHeight))
    .toBeLessThan(60);
  await checkActions();
});

test('copies, regenerates in read mode and edits without sending on IME Enter', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await login(page);
  await toolbar(page).click();
  const question = filter;
  await send(page, question);
  await expect(button(page, '重新生成')).toBeVisible();
  await button(page, '复制提问').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(question);
  await button(page, '复制回复').last().click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('林微');
  await button(page, '重新生成').click();
  await expect(button(page, '复制提问')).toHaveCount(2);
  await expect(page.getByRole('combobox', { name: '操作模式' })).toContainText('只读');
  await button(page, '编辑重发').first().click();
  await expect(input(page)).toHaveValue(question);
  await input(page).dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(input(page)).toHaveValue(question);
  await input(page).press('Shift+Enter');
  await expect(input(page)).toHaveValue(question + '\n');
});

// AI modified: editing a history row must not replace the current conversation or its draft.
test('renames, searches and deletes a past conversation without losing the active draft', async ({
  page,
}) => {
  await login(page);
  await toolbar(page).click();
  await send(page, filter);
  await expect(input(page)).toBeEnabled();
  await button(page, '新会话').click();
  await input(page).fill('待发送的问题');
  await button(page, '会话与任务记录').click();
  await button(page, '重命名').click();
  const title = page.getByRole('textbox', { name: '重命名' });
  await title.fill('用户筛选');
  await title.press('Enter');
  await expect(title).toHaveCount(0);
  const search = page.getByPlaceholder('搜索本页会话');
  await search.fill('不匹配');
  await expect(button(page, '删除会话')).toHaveCount(0);
  await search.fill('用户筛选');
  await button(page, '删除会话').click();
  await expect(page.getByText(/确认删除会话及全部任务/)).toBeVisible();
  await button(page, '删除会话').click();
  await expect(button(page, '删除会话')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(input(page)).toHaveValue('待发送的问题');
});
