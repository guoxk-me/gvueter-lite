import { readFileSync } from 'node:fs';
import manifest from '../../package.json' with { type: 'json' };
import brand from '../../src/config/brand-defaults.json' with { type: 'json' };
import { expect, test } from '@playwright/test';
import type { AccountSession } from '../../src/api/auth/contracts.js';
// AI modified: shell regressions now enter through the Mock login instead of a hard-coded identity.
test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
});

// AI modified: group choices must survive drawer remounts, including a manually closed active group.
test('navigation groups survive drawer reopening and viewport changes', async ({ page }) => {
  await page.goto('/components/tables');
  // AI modified: the lazy table route must settle before opening navigation that closes on route changes.
  await expect(page.getByRole('region', { name: '项目列表', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const openNavigation = page.getByRole('button', { name: '打开导航菜单', exact: true });
  await openNavigation.click();
  const tablesGroup = page.getByRole('button', { name: '表格', exact: true });
  const system = page.getByRole('button', { name: '系统管理', exact: true });
  await tablesGroup.click();
  await system.click();
  await page.getByRole('button', { name: '关闭导航菜单', exact: true }).click();
  await openNavigation.click();
  await expect(tablesGroup).toHaveAttribute('aria-expanded', 'false');
  await expect(system).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(tablesGroup).toHaveAttribute('aria-expanded', 'false');
  await expect(system).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  await page.getByRole('dialog').getByRole('combobox').fill('角色管理');
  await page.getByRole('dialog').getByRole('combobox').press('Enter');
  await expect(page).toHaveURL(/\/system\/roles$/);
  await expect(system).toHaveAttribute('aria-expanded', 'true');
  await expect(tablesGroup).toHaveAttribute('aria-expanded', 'false');
  await page.setViewportSize({ width: 390, height: 844 });
  await openNavigation.click();
  await expect(system).toHaveAttribute('aria-expanded', 'true');
  await expect(tablesGroup).toHaveAttribute('aria-expanded', 'false');
});

// AI modified: the first keyboard stop bypasses chrome without replacing query/hash or opening another tab.
test('skip link focuses main content without changing the current route', async ({ page }) => {
  await page.goto('/components/forms?mode=keyboard#details');
  await expect(page.getByRole('heading', { name: '基础表单', exact: true })).toBeVisible();
  const skip = page.getByRole('link', { name: '跳到主内容', exact: true });
  const main = page.getByRole('main');
  expect((await skip.boundingBox())!.width).toBe(1);
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  expect((await skip.boundingBox())!.width).toBeGreaterThan(80);
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();
  await expect(page).toHaveURL(/\/components\/forms\?mode=keyboard#details$/);
  expect((await skip.boundingBox())!.width).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await skip.focus();
  await skip.press('Enter');
  await expect(main).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

// AI modified: use isolated mock account content to verify real wrapping, avatar geometry and short-screen access.
test('long account labels wrap inside the panel without shrinking its avatar', async ({ page }) => {
  const displayName = '企业工作空间跨部门协作管理员'.repeat(3);
  const roleName = 'WorkspaceAdministrationAndReporting'.repeat(3);
  await page.evaluate(
    async ({ displayName, roleName }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('gvueter-auth-mock-v1', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction('server', 'readwrite');
          const store = transaction.objectStore('server');
          const request = store.get('state');
          request.onsuccess = () => {
            const state = request.result as { session: AccountSession; scenario: string };
            state.session.user.displayName = displayName;
            state.session.user.roleName = roleName;
            store.put(state, 'state');
          };
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
      } finally {
        database.close();
      }
    },
    { displayName, roleName },
  );
  await page.reload();
  const account = page.getByRole('button', { name: `个人信息：${displayName}`, exact: true });
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 320, height: 568 },
    { width: 390, height: 360 },
  ]) {
    await page.setViewportSize(viewport);
    if (viewport.width < 768) {
      await page.getByRole('button', { name: '打开导航菜单', exact: true }).click();
    }
    await account.click();
    const panel = page.getByRole('dialog', { name: `个人信息：${displayName}`, exact: true });
    await expect(panel).toHaveCSS('opacity', '1');
    await expect(panel.getByText(displayName, { exact: true })).toBeVisible();
    await expect(panel.getByText(roleName, { exact: true })).toBeVisible();
    const geometry = await panel.evaluate((element) => {
      const avatar = element.querySelector('span')!.getBoundingClientRect();
      return {
        avatarWidth: avatar.width,
        avatarHeight: avatar.height,
        width: element.clientWidth,
        scrollWidth: element.scrollWidth,
      };
    });
    expect(geometry.avatarWidth).toBe(40);
    expect(geometry.avatarHeight).toBe(40);
    expect(geometry.scrollWidth).toBe(geometry.width);
    const logout = panel.getByRole('button', { name: '退出登录', exact: true });
    await logout.focus();
    await expect(logout).toBeInViewport();
    // AI modified: keep screenshots in Playwright's per-test output directory on every runner.
    if (viewport.width === 320)
      await page.screenshot({ path: test.info().outputPath('gvueter-account-long-labels.png') });
    await page.keyboard.press('Escape');
    await expect(account).toBeFocused();
    if (viewport.width < 768) {
      await page.getByRole('button', { name: '关闭导航菜单', exact: true }).click();
    }
  }
});

// AI modified: regress the shell after a verified Mock session; production has no auth adapter yet.
test('route, browser history and tabs stay aligned without mounting business pages', async ({
  page,
}) => {
  const errors: string[] = [];
  const businessRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/contacts'))
      businessRequests.push(request.url());
  });
  await page.goto('/components/forms?mode=first');
  await expect(page.getByRole('heading', { name: '基础表单', exact: true })).toBeVisible();
  const sidebar = page.getByRole('navigation', { name: '主导航' });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  const crumbs = page.getByRole('navigation', { name: '面包屑' });
  await sidebar.getByRole('button', { name: '表格', exact: true }).press('ArrowRight');
  await sidebar.getByRole('link', { name: '基础表格', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await page.goBack();
  await expect(crumbs).toContainText('基础表单');
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('基础表单');
  await page.goForward();
  await expect(page.getByRole('heading', { name: '基础表格', exact: true })).toBeVisible();
  await tabs.getByRole('button', { name: '关闭基础表格标签' }).click();
  await expect(page).toHaveURL(/\/components\/forms\?mode=first$/);
  await tabs.getByRole('button', { name: '关闭基础表单标签' }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  await expect(tabs.getByRole('button', { name: '关闭首页标签' })).toHaveCount(0);
  await sidebar.getByRole('link', { name: '用户管理', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/users$/);
  await sidebar.getByRole('link', { name: '角色管理', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/roles$/);
  // AI modified: right-clicking an inactive tab must target it without changing the current route.
  await expect(page.getByRole('button', { name: '标签操作', exact: true })).toHaveCount(0);
  await tabs.getByRole('link', { name: '用户管理', exact: true }).click({ button: 'right' });
  await expect(page).toHaveURL(/\/system\/roles$/);
  await page.getByRole('menuitem', { name: '关闭当前', exact: true }).click();
  await expect(tabs.getByRole('link', { name: '用户管理', exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/system\/roles$/);
  await sidebar.getByRole('link', { name: '用户管理', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/users$/);
  await sidebar.getByRole('link', { name: '角色管理', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/roles$/);
  await tabs.getByRole('link', { name: '用户管理', exact: true }).click({ button: 'right' });

  await page.getByRole('menuitem', { name: '关闭其他', exact: true }).click();
  await expect(tabs.getByRole('link')).toHaveCount(2);
  await expect(tabs.getByRole('link', { name: '用户管理', exact: true })).toBeVisible();
  await tabs.getByRole('link', { name: '用户管理', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '关闭全部', exact: true }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  await expect(tabs.getByRole('link')).toHaveCount(1);
  await tabs.getByRole('link', { name: '首页', exact: true }).press('Shift+F10');
  await expect(page.getByRole('menuitem', { name: '关闭当前', exact: true })).toHaveAttribute(
    'data-disabled',
    '',
  );
  await page.keyboard.press('Escape');
  await page.goto('/a-page-that-does-not-exist');
  await expect(page.getByRole('heading', { name: '页面不存在' })).toBeVisible();
  await expect(tabs.getByRole('link')).toHaveCount(1);
  await page.getByRole('link', { name: '返回首页', exact: true }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
  await expect(page.locator('main table, main form')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '开发 Mock 控制' })).toHaveCount(0);
  // AI modified: the restored account block stays a preview and must not start authentication requests.
  const account = page.getByRole('button', { name: '个人信息：示例用户', exact: true });
  await account.click();
  const accountPanel = page.getByRole('dialog', { name: '个人信息：示例用户', exact: true });
  await expect(accountPanel).toContainText('预览账号');
  await page.keyboard.press('Escape');
  await expect(accountPanel).toBeHidden();
  await expect(account).toBeFocused();
  expect(businessRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('collapsed navigation, search, preferences and desktop geometry match layout A', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/components/tables');
  const sidebar = page.getByRole('complementary', { name: '侧边菜单' });
  const header = page.locator('header');
  const nav = page.getByRole('navigation', { name: '主导航' });
  const toggleSeamOffset = () =>
    page.locator('button[aria-controls="app-sidebar"]').evaluate((button) => {
      const control = button.getBoundingClientRect();
      const boundary = document.getElementById('app-sidebar')!.getBoundingClientRect().right;
      return control.left + control.width / 2 - boundary;
    });
  await expect(sidebar).toHaveCSS('width', '224px');
  expect(await toggleSeamOffset()).toBe(0);
  await expect(header).toHaveCSS('height', '56px');
  await nav.getByRole('button', { name: '表单', exact: true }).press('ArrowRight');
  await expect(nav.getByRole('link', { name: '基础表单', exact: true })).toHaveCSS(
    'height',
    '36px',
  );
  await nav.getByRole('button', { name: '系统管理', exact: true }).click();
  await page.getByRole('button', { name: '折叠侧栏' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  expect(await toggleSeamOffset()).toBe(0);
  const avatarCenter = await page
    .getByRole('button', { name: '个人信息：示例用户', exact: true })
    .locator('span')
    .first()
    .evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.left + box.width / 2;
    });
  expect(avatarCenter).toBe(36);
  const group = nav.getByRole('button', { name: '表单', exact: true });
  await group.hover();
  await expect(nav.getByRole('link', { name: '基础表单', exact: true })).toBeVisible();
  // AI modified: pausing inside the detached flyout gap must survive the delayed pointer-leave close.
  const groupBounds = await group.boundingBox();
  await page.mouse.move(76, groupBounds!.y + 20);
  await page.waitForTimeout(200);
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  await page.mouse.move(500, 500);
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await group.hover();
  await expect(nav.getByRole('link', { name: '基础表单', exact: true })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('gvueter-shell-collapsed.png'),
  });
  await nav.getByRole('link', { name: '基础表单', exact: true }).click();
  await expect(page.getByRole('heading', { name: '基础表单', exact: true })).toBeVisible();
  await expect(group).toBeFocused();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  const system = nav.getByRole('button', { name: '系统管理', exact: true });
  await system.focus();
  await page.keyboard.press('Tab');
  await expect(nav.getByRole('link', { name: '用户管理', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(system).toBeFocused();
  await expect(system).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: '展开侧栏' }).click();
  await expect(system).toHaveAttribute('aria-expanded', 'false');
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  const search = page.getByRole('button', { name: '搜索菜单', exact: true });
  await search.click();
  const searchDialog = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  await expect(page.getByRole('combobox', { name: '菜单名称' })).toBeFocused();
  await page.getByRole('combobox', { name: '菜单名称' }).fill('不存在的菜单');
  await expect(searchDialog.getByRole('status')).toHaveText('没有匹配的菜单');
  await page.getByRole('combobox', { name: '菜单名称' }).fill('树形');
  await page.getByRole('combobox', { name: '菜单名称' }).press('Enter');
  await expect(page.getByRole('heading', { name: '树形表格', exact: true })).toBeVisible();
  await expect(searchDialog).toBeHidden();
  await expect(search).toBeFocused();
  const settings = header.getByRole('button', { name: '显示偏好', exact: true });
  await settings.click();
  const preferences = page.getByRole('dialog', { name: '显示偏好', exact: true });
  await expect(preferences).toHaveCSS('width', '340px');
  await preferences.getByRole('switch', { name: '显示多标签栏' }).click();
  await expect(page.locator('nav[aria-label="已打开的页面"]')).toHaveCount(0);
  await preferences.getByRole('switch', { name: '显示多标签栏' }).click();
  await expect(page.locator('nav[aria-label="已打开的页面"]')).toHaveCount(1);
  await page.screenshot({
    path: test.info().outputPath('gvueter-shell-settings.png'),
  });
  await preferences.getByRole('switch', { name: '折叠侧边菜单' }).click();
  await expect(page.locator('aside[aria-label="侧边菜单"]')).toHaveCSS('width', '72px');
  await page.keyboard.press('Escape');
  await expect(preferences).toBeHidden();
  await expect(settings).toBeFocused();
  await page.reload();
  await expect(sidebar).toHaveCSS('width', '72px');
  await settings.click();
  await preferences.getByRole('button', { name: '恢复默认', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(sidebar).toHaveCSS('width', '224px');
  await expect(page.getByRole('navigation', { name: '已打开的页面' })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
  const initialHeaderTop = await header.evaluate((element) => element.getBoundingClientRect().top);
  await page.locator('main').evaluate((element) => {
    element.scrollTop = 200;
  });
  expect(await header.evaluate((element) => element.getBoundingClientRect().top)).toBe(
    initialHeaderTop,
  );
  await page.setViewportSize({ width: 900, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(900);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator('main').evaluate((element) => {
    element.scrollTop = 0;
  });
  await nav.getByRole('button', { name: '表单', exact: true }).press('ArrowRight');
  // AI modified: capture a nested route with multiple tabs to review the complete shell hierarchy.
  await nav.getByRole('link', { name: '基础表单', exact: true }).click();
  await nav.getByRole('link', { name: '基础表格', exact: true }).click();
  await expect(page.getByRole('heading', { name: '基础表格', exact: true })).toBeVisible();
  await page.mouse.move(1100, 800);
  await page.screenshot({
    path: test.info().outputPath('gvueter-shell.png'),
    animations: 'disabled',
  });
});

// AI modified: narrow layouts must preserve navigation and focus without scrolling the entire shell horizontally.
test('responsive shell keeps tools reachable and mobile navigation dismissible', async ({
  page,
}) => {
  for (const width of [1440, 1024, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByRole('button', { name: '搜索菜单', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: '显示偏好', exact: true })).toBeInViewport();
    if (width >= 768) {
      await expect(
        page.getByRole('button', { name: '个人信息：示例用户', exact: true }),
      ).toBeInViewport();
    }
  }
  const menu = page.getByRole('button', { name: '打开导航菜单', exact: true });
  const drawer = page.getByRole('dialog', { name: '导航菜单', exact: true });
  await menu.click();
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveCSS('animation-name', 'shell-drawer-in');
  await drawer.getByRole('button', { name: '表格', exact: true }).press('ArrowRight');
  await drawer.getByRole('link', { name: '基础表格', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await drawer.getByRole('link', { name: '基础表格', exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await drawer.getByRole('link', { name: '基础表格', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
  for (const title of ['基础表格', '基础表单', '用户管理', '角色管理']) {
    await menu.click();
    if (title === '基础表单')
      await drawer.getByRole('button', { name: '表单', exact: true }).click();
    await drawer.getByRole('link', { name: title, exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(drawer).toBeHidden();
  }
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await expect(tabs.locator('[aria-current="page"]')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  await expect(page.getByRole('combobox', { name: '菜单名称' })).toBeFocused();
  await expect(page.getByRole('combobox', { name: '菜单名称' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '搜索菜单', exact: true })).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await menu.click();
  await expect(drawer).toHaveCSS('animation-name', 'none');
  await drawer.getByRole('button', { name: '关闭导航菜单', exact: true }).click();
  await expect(menu).toBeFocused();
  await menu.click();
  await page.setViewportSize({ width: 900, height: 800 });
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('button', { name: '折叠侧栏', exact: true })).toBeFocused();
  await expect(page.locator('#app-sidebar')).toHaveCount(1);
  await page.getByRole('button', { name: '折叠侧栏', exact: true }).click();
  await expect(page.getByRole('complementary', { name: '侧边菜单' })).toHaveCSS('width', '72px');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: '显示偏好', exact: true }).click();
  await expect(page.getByRole('switch', { name: '折叠侧边菜单', exact: false })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 900, height: 800 });
  await expect(page.getByRole('complementary', { name: '侧边菜单' })).toHaveCSS('width', '72px');
});

// AI modified: sample rendered frames to verify route motion without shifting the shell or animating reduced-motion users.
for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`page transitions keep the shell stable with ${reducedMotion} motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await expect(page.locator('main .shell-page')).toHaveCSS('opacity', '1');
    await page
      .getByRole('navigation', { name: '主导航' })
      .getByRole('button', { name: '表单', exact: true })
      .press('ArrowRight');
    const frames = await page.evaluate(async () => {
      const header = document.querySelector('header')!;
      const sidebar = document.getElementById('app-sidebar')!;
      const headerTop = header.getBoundingClientRect().top;
      const sidebarRight = sidebar.getBoundingClientRect().right;
      const samples: Array<{
        title: string;
        opacity: number;
        shifted: boolean;
        duration: string;
        matchesRoute: boolean;
        stable: boolean;
        count: number;
      }> = [];
      document
        .querySelector<HTMLAnchorElement>('nav[aria-label="主导航"] a[href="/components/forms"]')!
        .click();
      const started = performance.now();
      await new Promise<void>((resolve) => {
        function sample() {
          const content = document.querySelector<HTMLElement>('main .shell-page');
          const style = content ? getComputedStyle(content) : undefined;
          const title = header.querySelector('h1')?.textContent?.trim() ?? '';
          samples.push({
            title,
            opacity: Number(style?.opacity ?? 0),
            shifted: Boolean(style && style.transform !== 'none'),
            duration: style?.animationDuration ?? '',
            matchesRoute: title === (location.pathname === '/' ? '首页' : '基础表单'),
            stable:
              header.getBoundingClientRect().top === headerTop &&
              sidebar.getBoundingClientRect().right === sidebarRight,
            count: document.querySelectorAll('main .shell-page').length,
          });
          if (performance.now() - started < 1000) requestAnimationFrame(sample);
          else resolve();
        }
        requestAnimationFrame(sample);
      });
      return samples;
    });
    expect(frames.length).toBeGreaterThan(0);
    expect(
      frames.every(
        (frame) => frame.stable && frame.count === 1 && !frame.shifted && frame.matchesRoute,
      ),
    ).toBe(true);
    if (reducedMotion === 'reduce') {
      expect(frames.every((frame) => frame.opacity === 1 && frame.duration === '0s')).toBe(true);
    } else {
      expect(
        frames.filter((frame) => frame.title === '首页').every((frame) => frame.opacity === 1),
      ).toBe(true);
      expect(frames.every((frame) => frame.duration === '0.12s')).toBe(true);
      expect(
        frames.some(
          (frame) => frame.title === '基础表单' && frame.opacity > 0 && frame.opacity < 1,
        ),
      ).toBe(true);
    }
    await expect(page.getByRole('heading', { name: '基础表单', exact: true })).toBeVisible();
    const navigation = page.getByRole('navigation', { name: '主导航' });
    await navigation.getByRole('link', { name: '用户管理', exact: true }).click();
    await navigation.getByRole('link', { name: '角色管理', exact: true }).click();
    await navigation.getByRole('link', { name: '基础表单', exact: true }).click();
    await expect(page).toHaveURL(/\/components\/forms$/);
    await expect(page.locator('header h1')).toHaveText('基础表单');
    await expect(page.locator('main .shell-page')).not.toHaveAttribute('inert');
    await expect(page.locator('main .shell-page')).toHaveCSS('opacity', '1');
  });
}

// AI modified: sample actual motion so the seam cannot lag behind the sidebar or ignore reduced-motion preferences.
test('sidebar motion follows the seam and respects reduced motion', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '折叠侧栏' })).toBeVisible();
  const frames = await page.evaluate(async () => {
    const sidebar = document.getElementById('app-sidebar')!;
    const toggle = document.querySelector<HTMLButtonElement>(
      'button[aria-controls="app-sidebar"]',
    )!;
    toggle.click();
    const samples: Array<{ width: number; offset: number }> = [];
    const started = performance.now();
    await new Promise<void>((resolve) => {
      function sample() {
        const boundary = sidebar.getBoundingClientRect();
        const control = toggle.getBoundingClientRect();
        samples.push({
          width: boundary.width,
          offset: control.left + control.width / 2 - boundary.right,
        });
        if (performance.now() - started < 360) requestAnimationFrame(sample);
        else resolve();
      }
      requestAnimationFrame(sample);
    });
    return samples;
  });
  expect(frames.some((frame) => frame.width > 72 && frame.width < 224)).toBe(true);
  expect(frames.every((frame) => Math.abs(frame.offset) < 0.6)).toBe(true);
  await expect(page.getByRole('complementary', { name: '侧边菜单' })).toHaveCSS('width', '72px');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: '展开侧栏' }).click();
  await expect(page.getByRole('complementary', { name: '侧边菜单' })).toHaveCSS('width', '224px');
  await expect(page.locator('.shell-frame')).toHaveCSS('transition-duration', '0s');
});

// AI modified: rapid reversals must keep the same menu nodes and remove hidden children from keyboard navigation.
test('sidebar and submenu motion can reverse without remounting menu content', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '折叠侧栏', exact: true })).toBeVisible();
  const motion = await page.evaluate(async () => {
    const sidebar = document.getElementById('app-sidebar')!;
    const toggle = document.querySelector<HTMLButtonElement>(
      'button[aria-controls="app-sidebar"]',
    )!;
    const group = sidebar.querySelector<HTMLButtonElement>('button[aria-label="图表"]')!;
    const submenu = document.getElementById('inline-menu-components')!;
    const link = submenu.querySelector('a')!;
    // AI modified: sample the CSS transition timeline independently of runner frame rate.
    async function sampleTransition(element: Element, property: string, progress: number) {
      await Promise.resolve();
      const transition = element
        .getAnimations()
        .find(
          (animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === property,
        );
      if (!transition?.effect) throw Error('Missing transition for ' + property);
      const duration = Number(transition.effect.getComputedTiming().duration);
      transition.currentTime = duration * progress;
    }
    const frame = sidebar.closest('.shell-frame')!;
    const submenuGrid = submenu.parentElement!;
    toggle.click();
    await sampleTransition(frame, 'grid-template-columns', 0.35);
    const midwayWidth = sidebar.getBoundingClientRect().width;
    const hiddenDuringCollapse = submenu.closest('[inert]') !== null;
    toggle.click();
    await Promise.resolve();
    await Promise.all(
      frame.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => {})),
    );
    const restoredWidth = sidebar.getBoundingClientRect().width;
    group.click();
    await sampleTransition(submenuGrid, 'grid-template-rows', 0.35);
    const midwayHeight = submenu.getBoundingClientRect().height;
    const hiddenDuringClose = submenu.closest('[inert]') !== null;
    group.click();
    await Promise.resolve();
    await Promise.all(submenuGrid.getAnimations().map((animation) => animation.finished));
    return {
      midwayWidth,
      restoredWidth,
      midwayHeight,
      restoredHeight: submenu.getBoundingClientRect().height,
      hiddenDuringCollapse,
      hiddenDuringClose,
      sameLink: submenu.querySelector('a') === link,
      activeAgain: !submenu.closest('[inert]'),
    };
  });
  expect(motion.midwayWidth).toBeGreaterThan(72);
  expect(motion.midwayWidth).toBeLessThan(224);
  expect(motion.restoredWidth).toBe(224);
  expect(motion.midwayHeight).toBeGreaterThan(0);
  expect(motion.midwayHeight).toBeLessThan(motion.restoredHeight);
  expect(motion.hiddenDuringCollapse && motion.hiddenDuringClose).toBe(true);
  expect(motion.sameLink && motion.activeAgain).toBe(true);
});

// AI modified: cover the audited click dead zones and focus loss through actual browser input.
test('tab surfaces navigate and closing controls restore a surviving link', async ({ page }) => {
  await page.goto('/components/forms');
  const navigation = page.getByRole('navigation', { name: '主导航' });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await navigation.getByRole('button', { name: '表格', exact: true }).press('ArrowRight');
  await navigation.getByRole('link', { name: '基础表格', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/tables$/);
  const form = tabs.getByRole('link', { name: '基础表单', exact: true });
  const bounds = await form.locator('..').boundingBox();
  await page.mouse.click(bounds!.x + 4, bounds!.y + bounds!.height / 2);
  await expect(page).toHaveURL(/\/components\/forms$/);
  await tabs.getByRole('link', { name: '首页', exact: true }).locator('svg').click();
  await expect(page).toHaveURL(/\/$/);
  await tabs.getByRole('button', { name: '关闭基础表格标签' }).press('Enter');
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();
  await form.click();
  await tabs.getByRole('button', { name: '关闭基础表单标签' }).press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();

  await navigation.getByRole('link', { name: '基础表单', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/forms$/);
  await navigation.getByRole('link', { name: '基础表格', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await form.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '关闭当前', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await expect(tabs.getByRole('link', { name: '基础表格', exact: true })).toBeFocused();
  await tabs.getByRole('link', { name: '基础表格', exact: true }).press('Shift+F10');
  await page.getByRole('menuitem', { name: '关闭全部', exact: true }).click();
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();
  await tabs.getByRole('link', { name: '首页', exact: true }).press('Shift+F10');
  await page.keyboard.press('Escape');
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();
});

// AI modified: selection, IME confirmation and filtering must not unexpectedly navigate or move the input.
test('menu search selects with arrows and stays anchored across result counts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/components/tables');
  const search = page.getByRole('button', { name: '搜索菜单', exact: true });
  await search.press('ControlOrMeta+k');
  const query = page.getByRole('combobox', { name: '菜单名称' });
  const dialog = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  await expect(query).toBeFocused();
  await expect(dialog).toHaveCSS('transform', 'none');
  const inputTop = (await query.boundingBox())!.y;
  await query.fill('管理');
  await expect(page.getByRole('option', { selected: true })).toContainText('用户管理');
  await query.press('ArrowDown');
  await expect(page.getByRole('option', { selected: true })).toContainText('角色管理');
  await query.press('ArrowUp');
  await expect(page.getByRole('option', { selected: true })).toContainText('用户管理');
  // ArrowUp from the first match wraps to the last permitted page.
  await query.press('ArrowUp');
  await expect(dialog.getByRole('option').last()).toHaveAttribute('aria-selected', 'true');
  await expect(query).toBeFocused();
  expect((await query.boundingBox())!.y).toBeCloseTo(inputTop, 1);
  await query.fill('不存在的菜单');
  await expect(dialog.getByRole('status')).toHaveText('没有匹配的菜单');
  await query.press('ArrowDown');
  await query.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(query).not.toHaveAttribute('aria-activedescendant');
  expect((await query.boundingBox())!.y).toBeCloseTo(inputTop, 1);
  await query.fill('管理');
  await query.press('ArrowDown');
  await query.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await page.screenshot({
    path: test.info().outputPath('gvueter-search-refined.png'),
  });
  await query.press('Enter');
  await expect(page).toHaveURL(/\/system\/roles$/);
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();

  await page.setViewportSize({ width: 1280, height: 360 });
  await search.click();
  await query.press('ArrowUp');
  const selected = dialog.getByRole('option').last();
  await expect(selected).toHaveAttribute('aria-selected', 'true');
  await expect(selected).toContainText('项目仓库');
  await expect(selected).toBeInViewport();
  await expect(page.getByText('↑ ↓ 选择 · Enter 打开 · Esc 关闭')).toBeInViewport();
  // AI modified: the last entry opens a separate tab without navigating away from the current page.
  const repositoryUrl = 'https://github.com/guoxk-me/gvueter-lite';
  await page.context().route(repositoryUrl, (route) => route.fulfill({ body: 'Repository' }));
  const opened = page.context().waitForEvent('page');
  await selected.click();
  const repository = await opened;
  await expect(repository).toHaveURL(repositoryUrl);
  await repository.close();
  await expect(page).toHaveURL(/\/system\/roles$/);
  await search.click();
  await query.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();
});

// AI modified: global shortcuts must restore a usable focus target even when opened from page content.
test('menu search restores shortcut focus or falls back to its header trigger', async ({
  page,
}) => {
  await page.goto('/components/tables');
  const search = page.getByRole('button', { name: '搜索菜单', exact: true });
  const dialog = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  await page.getByRole('heading', { name: '基础表格', exact: true }).click();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('combobox', { name: '菜单名称' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();

  const home = page
    .getByRole('navigation', { name: '已打开的页面' })
    .getByRole('link', { name: '首页', exact: true });
  await home.press('ControlOrMeta+k');
  await expect(page.getByRole('combobox', { name: '菜单名称' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(home).toBeFocused();
});

// AI modified: switching from account actions to a modal must not retain an old layer or steal focus back.
test('account popover hands focus to shell dialogs at 1440px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  const account = page.getByRole('button', {
    name: '个人信息：示例用户',
    exact: true,
    includeHidden: true,
  });
  const accountPanel = page.getByRole('dialog', {
    name: '个人信息：示例用户',
    exact: true,
    includeHidden: true,
  });
  const search = page.getByRole('button', { name: '搜索菜单', exact: true });
  const searchPanel = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  const query = page.getByRole('combobox', { name: '菜单名称', exact: true });
  for (const closeImmediately of [false, true]) {
    await account.click();
    await accountPanel
      .getByRole('button', { name: '退出登录', exact: true })
      .press('ControlOrMeta+k');
    await expect(query).toBeFocused();
    await expect(account).toHaveAttribute('aria-expanded', 'false');
    if (!closeImmediately) {
      await expect(accountPanel).toHaveCount(0);
      await expect(query).toBeFocused();
    }
    await query.press('Escape');
    await expect(searchPanel).toHaveCount(0);
    await expect(accountPanel).toHaveCount(0);
    await expect(search).toBeFocused();
  }
  // Normal dismissal still returns to the avatar after a modal handoff.
  await account.click();
  await accountPanel.getByRole('button', { name: '退出登录', exact: true }).press('Escape');
  await expect(accountPanel).toHaveCount(0);
  await expect(account).toBeFocused();
  const settings = page.getByRole('button', { name: '显示偏好', exact: true });
  await account.click();
  await settings.click();
  await expect(accountPanel).toHaveCount(0);
  await expect(page.getByRole('button', { name: '关闭显示偏好', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '关闭显示偏好', exact: true }).press('Escape');
  await expect(page.getByRole('dialog', { name: '显示偏好', exact: true })).toHaveCount(0);
  await expect(settings).toBeFocused();
});

// AI modified: larger touch rows must preserve menu targeting, enabled actions and close-focus restoration.
test('mobile tab menu rows are 44px while desktop stays compact', async ({ page }) => {
  await page.goto('/components/forms');
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('button', { name: '表格', exact: true })
    .press('ArrowRight');
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '基础表格', exact: true })
    .click();
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  const table = tabs.getByRole('link', { name: '基础表格', exact: true });
  await table.press('Shift+F10');
  const closeCurrent = page.getByRole('menuitem', { name: '关闭当前', exact: true });
  expect((await closeCurrent.boundingBox())!.height).toBeLessThan(44);
  await closeCurrent.press('Escape');
  await page.setViewportSize({ width: 320, height: 568 });
  await table.press('Shift+F10');
  for (const action of await page.getByRole('menuitem').all()) {
    // AI modified: ignore subpixel transform rounding while still requiring the 44px touch target.
    await expect(action).toHaveCSS('min-height', '44px');
    expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(43.99);
    await expect(action).toBeInViewport();
  }
  await page.getByRole('menuitem', { name: '关闭其他', exact: true }).click();
  await expect(tabs.getByRole('link', { name: '基础表单', exact: true })).toHaveCount(0);
  await expect(table).toBeFocused();
  await expect(page).toHaveURL(/\/components\/tables$/);
  await table.press('Shift+F10');
  await closeCurrent.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();
});

// AI modified: reduced motion must cover every shell portal, not just the sidebar transition.
test('shell portals use consistent motion and respect reduced motion', async ({ page }) => {
  await page.goto('/');
  const account = page.getByRole('button', { name: '个人信息：示例用户', exact: true });
  await account.click();
  const accountPanel = page.getByRole('dialog', { name: '个人信息：示例用户', exact: true });
  await expect(accountPanel).toHaveCSS('animation-duration', '0.14s');
  await page.keyboard.press('Escape');
  await expect(accountPanel).toBeHidden();
  const settings = page.getByRole('button', { name: '显示偏好', exact: true });
  await settings.click();
  const preferences = page.getByRole('dialog', { name: '显示偏好', exact: true });
  await expect(preferences).toHaveCSS('animation-name', 'shell-drawer-in');
  await expect(preferences).toHaveCSS('animation-duration', '0.2s');
  await page.keyboard.press('Escape');
  await expect(preferences).toBeHidden();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settings.click();
  await expect(preferences).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.shell-overlay')).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(preferences).toBeHidden();
  await account.click();
  await expect(accountPanel).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(accountPanel).toBeHidden();
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '搜索菜单', exact: true })).toHaveCSS(
    'animation-name',
    'none',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '搜索菜单', exact: true })).toBeHidden();
  await page
    .getByRole('navigation', { name: '已打开的页面' })
    .getByRole('link', { name: '首页', exact: true })
    .click({ button: 'right' });
  await expect(page.getByRole('menu')).toHaveCSS('animation-name', 'none');
});

// AI modified: platform hints must match the working modifier, not just the host running the tests.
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

// AI modified: exercise the real browser fullscreen API and its external exit event alongside tooltip behavior.
test('header hints and fullscreen state follow pointer, keyboard and browser actions', async ({
  page,
}) => {
  await page.goto('/');
  const locale = page.getByRole('button', { name: '切换为 English', exact: true });
  const colorMode = page.getByRole('button', { name: '切换到深色模式', exact: true });
  const fullscreen = page.getByRole('button', { name: '全屏显示', exact: true });
  const settings = page.getByRole('button', { name: '显示偏好', exact: true });
  await fullscreen.hover();
  await expect(page.getByRole('tooltip')).toHaveText('全屏显示');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.mouse.move(600, 400);
  await page.getByRole('button', { name: '搜索菜单', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^打开站内通知/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(locale).toBeFocused();
  await expect(page.getByRole('tooltip', { name: '切换为 English', exact: true })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(colorMode).toBeFocused();
  await expect(page.getByRole('tooltip', { name: '切换为 English', exact: true })).toBeHidden();
  await expect(page.getByRole('tooltip', { name: '切换到深色模式', exact: true })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(fullscreen).toBeFocused();
  await expect(page.getByRole('tooltip', { name: '切换到深色模式', exact: true })).toBeHidden();
  await expect(page.getByRole('tooltip', { name: '全屏显示', exact: true })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(settings).toBeFocused();
  await expect(page.getByRole('tooltip', { name: '全屏显示', exact: true })).toBeHidden();
  await expect(page.getByRole('tooltip', { name: '显示偏好', exact: true })).toBeVisible();
  await settings.click();
  await expect(page.getByRole('tooltip')).toBeHidden();
  await expect(page.getByRole('dialog', { name: '显示偏好', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '显示偏好', exact: true })).toBeHidden();

  await fullscreen.click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement === document.documentElement))
    .toBe(true);
  const exit = page.getByRole('button', { name: '退出全屏', exact: true });
  await expect(exit).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(600, 400);
  await exit.hover();
  await expect(page.getByRole('tooltip', { name: '显示偏好', exact: true })).toBeHidden();
  await expect(page.getByRole('tooltip', { name: '退出全屏', exact: true })).toBeVisible();
  await exit.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
  await fullscreen.click();
  await expect(exit).toBeVisible();
  await page.evaluate(() => document.exitFullscreen());
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.move(600, 400);
  await settings.hover();
  await expect(page.getByRole('tooltip', { name: '全屏显示', exact: true })).toBeHidden();
  await expect(page.getByRole('tooltip', { name: '显示偏好', exact: true })).toBeVisible();
  await expect(
    page.locator(
      '.shell-popover[data-state="delayed-open"], .shell-popover[data-state="instant-open"]',
    ),
  ).toHaveCSS('animation-name', 'none');
});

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

// AI modified: shrinking the tab strip must preserve the active page, not just react to a route change.
test('active tab stays visible when the available width shrinks', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const navigation = page.getByRole('navigation', { name: '主导航', exact: true });
  await navigation.getByRole('button', { name: '表单', exact: true }).press('ArrowRight');
  await navigation.getByRole('button', { name: '表格', exact: true }).press('ArrowRight');
  for (const title of ['基础表格', '扩展表单', '基础表单', '用户管理', '角色管理']) {
    await navigation.getByRole('link', { name: title, exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await expect
    .poll(() =>
      tabs.evaluate((strip) => {
        const active = strip.querySelector('[data-active="true"]')!.getBoundingClientRect();
        const bounds = strip.getBoundingClientRect();
        return active.left >= bounds.left - 1 && active.right <= bounds.right + 1;
      }),
    )
    .toBe(true);
  await expect(page.locator('[data-scroll-edge="start"]')).toBeVisible();
  await expect(page.locator('[data-scroll-edge="end"]')).toHaveCount(0);
  await tabs.evaluate((strip) => {
    strip.scrollLeft = 0;
  });
  await expect(page.locator('[data-scroll-edge="start"]')).toHaveCount(0);
  await expect(page.locator('[data-scroll-edge="end"]')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('[data-scroll-edge]')).toHaveCount(0);
});

// AI modified: reset controls must restore the full menu and typing focus without accidentally navigating.
test('search clear actions recover from no results on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  const query = page.getByRole('combobox', { name: '菜单名称' });
  const options = page.getByRole('option');
  const menuCount = await options.count();
  await expect(page.getByText('点击菜单打开', { exact: true })).toBeVisible();
  await query.fill('没有这个菜单');
  await expect(page.getByRole('status')).toHaveText('没有匹配的菜单');
  await expect(page.getByText('↑ ↓ 选择 · Enter 打开 · Esc 关闭')).toBeHidden();
  await page.getByRole('button', { name: '清空关键词', exact: true }).click();
  await expect(query).toHaveValue('');
  await expect(query).toBeFocused();
  await expect(options).toHaveCount(menuCount);
  await query.fill('管理');
  await page.getByRole('button', { name: '清空搜索关键词', exact: true }).press('Enter');
  await expect(query).toHaveValue('');
  await expect(query).toBeFocused();
  await expect(options).toHaveCount(menuCount);
  await expect(page.getByRole('option', { selected: true })).toContainText('首页');
  await expect(page).toHaveURL(/\/$/);
});

// AI modified: short-view recovery must be genuinely clickable, not merely present below a clipping boundary.
test('short search viewports keep empty-state recovery clear of the footer', async ({ page }) => {
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  const query = page.getByRole('combobox', { name: '菜单名称', exact: true });
  const clear = page.getByRole('button', { name: '清空关键词', exact: true });
  const menuCount = await page.getByRole('option').count();
  await expect(dialog).toHaveCSS('opacity', '1');
  for (const viewport of [
    { width: 390, height: 240 },
    { width: 320, height: 240 },
    { width: 844, height: 240 },
    { width: 390, height: 300 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(dialog).toHaveCSS('top', viewport.height <= 320 ? '8px' : '96px');
    // Header buttons animate their responsive size; measure anchoring after that resize finishes.
    await expect(page.getByRole('button', { name: '关闭搜索', exact: true })).toHaveCSS(
      'height',
      viewport.width < 768 ? '40px' : '32px',
    );
    await query.fill('不存在的菜单');
    await expect(page.getByRole('status')).toHaveText('没有匹配的菜单');
    const inputTop = (await query.boundingBox())!.y;
    await expect(query).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: '关闭搜索', exact: true })).toBeInViewport({
      ratio: 1,
    });
    expect(
      await clear.evaluate((button) => {
        const rect = button.getBoundingClientRect();
        return [rect.top + 1, rect.top + rect.height / 2, rect.bottom - 1].every((y) => {
          const target = document.elementFromPoint(rect.left + rect.width / 2, y);
          return target === button || button.contains(target);
        });
      }),
    ).toBe(true);
    const clearBounds = (await clear.boundingBox())!;
    const helpBounds = (await page.locator('#menu-search-help').boundingBox())!;
    expect(clearBounds.y + clearBounds.height).toBeLessThanOrEqual(helpBounds.y);
    await clear.click();
    await expect(query).toHaveValue('');
    await expect(query).toBeFocused();
    await expect(page.getByRole('option')).toHaveCount(menuCount);
    // Filtering and scrolling results must leave the input anchored, including the last keyboard choice.
    expect((await query.boundingBox())!.y).toBeCloseTo(inputTop, 1);
    await query.press('ArrowUp');
    const lastResult = dialog.getByRole('option').last();
    await expect(lastResult).toHaveAttribute('aria-selected', 'true');
    // Scroll positions round to device pixels; tolerate the resulting subpixel edge clipping.
    await expect(lastResult).toBeInViewport({ ratio: 0.99 });
    expect((await query.boundingBox())!.y).toBeCloseTo(inputTop, 1);
  }
  await query.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: '搜索菜单', exact: true })).toBeFocused();
});

// AI modified: group search resolves the same categories shown beside each page and preserves keyboard selection.
test('menu search finds pages by their displayed group', async ({ page }) => {
  // Group search should expose every system page available in this account's sidebar.
  const systemPages = await page.locator('#app-sidebar #inline-menu-system a').allTextContents();
  expect(systemPages).toContain('角色管理');
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  const query = page.getByRole('combobox', { name: '菜单名称' });
  await query.fill(' 系统管理 ');
  await expect(page.getByRole('option')).toHaveText(systemPages.map((title) => title + '系统管理'));
  await query.press('ArrowDown');
  await query.press('Enter');
  await expect(page.getByRole('heading', { name: '角色管理', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  await query.fill('工作空间');
  await expect(page.getByRole('option')).toHaveText([
    '首页工作空间',
    '站内通知1工作空间',
    '个人中心工作空间',
  ]);
});

test('collapsed link hints support keyboard focus, Escape and pointer hover', async ({ page }) => {
  const sidebar = page.getByRole('complementary', { name: '侧边菜单', exact: true });
  const navigation = page.getByRole('navigation', { name: '主导航', exact: true });
  await page.getByRole('button', { name: '折叠侧栏', exact: true }).click();
  const home = navigation.getByRole('link', { name: '首页', exact: true });
  const hint = page.getByRole('tooltip', { name: '首页', exact: true });
  await sidebar
    .getByRole('link', { name: `${brand.name} ${brand.edition} 首页`, exact: true })
    .press('Tab');
  await expect(home).toBeFocused();
  await expect(hint).toBeVisible();
  await home.press('Escape');
  await expect(hint).toBeHidden();
  await expect(home).toBeFocused();
  await page.mouse.move(600, 400);
  await home.hover();
  await expect(hint).toBeVisible();
  await page.getByRole('button', { name: '展开侧栏', exact: true }).click();
  await home.hover();
  await expect(hint).toBeHidden();
});

test('display preferences survive refresh and reset from mobile without losing the current page', async ({
  page,
}) => {
  await page.goto('/components/tables');
  await page.getByRole('button', { name: '折叠侧栏', exact: true }).click();
  await page.getByRole('button', { name: '显示偏好', exact: true }).click();
  await page.getByRole('switch', { name: '显示多标签栏', exact: true }).click();
  await page.getByRole('button', { name: '关闭显示偏好', exact: true }).click();
  await page.reload();
  await expect(page.locator('#app-sidebar')).toHaveAttribute('data-collapsed', 'true');
  await expect(page.getByRole('navigation', { name: '已打开的页面' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '显示偏好', exact: true }).click();
  await expect(page.getByRole('switch', { name: /折叠侧边菜单/ })).toBeDisabled();
  const reset = page.getByRole('button', { name: '恢复默认', exact: true });
  await reset.click();
  await expect(reset).toBeFocused();
  await expect(page.getByRole('switch', { name: '显示多标签栏', exact: true })).toBeChecked();
  await page.getByRole('button', { name: '关闭显示偏好', exact: true }).click();
  await page.reload();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('#app-sidebar')).toHaveAttribute('data-collapsed', 'false');
  await expect(page.getByRole('navigation', { name: '已打开的页面' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '基础表格', exact: true })).toBeVisible();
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

test('command actions and appearance presets work across reloads and smaller screens', async ({
  page,
}) => {
  const query = page.locator('#menu-query');
  async function command(keyword: string) {
    await page.keyboard.press('ControlOrMeta+k');
    await query.fill(keyword);
    await query.press('Enter');
  }
  await command('/system/users');
  await expect(page).toHaveURL(/\/system\/users$/);
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('option', { selected: true })).toContainText('用户管理');
  await query.press('Escape');
  await command('theme');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await command('preferences');
  const preferences = page.getByRole('dialog', { name: '显示偏好' });
  await expect(preferences).toBeVisible();
  const themes = preferences.getByRole('group', { name: '主题色' });
  await expect(themes.getByRole('button')).toHaveCount(6);
  const frame = page.locator('.shell-frame');
  const primaryColor = () =>
    frame.evaluate((shell) => getComputedStyle(shell).getPropertyValue('--primary'));
  const originalColor = await primaryColor();
  await themes.getByRole('button', { name: '紫色' }).click();
  await expect.poll(primaryColor).not.toBe(originalColor);
  await preferences.getByRole('button', { name: '紧凑' }).click();
  const assist = preferences.getByRole('combobox', { name: '视觉辅助' });
  await assist.press('Enter');
  const none = page.getByRole('option', { name: '无', exact: true });
  const grayscale = page.getByRole('option', { name: '灰阶', exact: true });
  await expect(none).toBeFocused();
  await none.press('ArrowDown');
  await expect(grayscale).toBeFocused();
  await grayscale.press('Enter');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-visual-assist', 'grayscale');
  await expect(root).toHaveCSS('filter', 'grayscale(1)');
  await expect(frame).toHaveCSS('--shell-content-gutter', '12px');
  await page.reload();
  await expect(root).toHaveAttribute('data-accent', 'violet');
  await expect(root).toHaveAttribute('data-density', 'compact');
  await expect(root).toHaveAttribute('data-visual-assist', 'grayscale');
  await expect(page.getByRole('heading', { name: '用户管理', level: 1 })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '显示偏好', exact: true }).click();
  await assist.click();
  await page.getByRole('option', { name: '增强色彩对比' }).click();
  await expect(root).toHaveAttribute('data-visual-assist', 'color-weak');
});

test('pinned tabs survive directional and bulk close and content maximization preserves the current page', async ({
  page,
}) => {
  const sidebar = page.getByRole('navigation', { name: '主导航' });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await sidebar.getByRole('button', { name: '表单', exact: true }).press('ArrowRight');
  await sidebar.getByRole('button', { name: '表格', exact: true }).press('ArrowRight');
  for (const name of ['基础表单', '基础表格', '用户管理']) {
    await sidebar.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  }
  const table = tabs.getByRole('link', { name: '基础表格', exact: true });
  await table.press('Shift+F10');
  await page.getByRole('menuitem', { name: '固定标签', exact: true }).click();
  await page.reload();
  await expect(table).toBeVisible();
  await expect(tabs.getByRole('link').nth(1)).toHaveText('基础表格');
  const users = tabs.getByRole('link', { name: '用户管理', exact: true });
  await users.press('Shift+F10');
  await page.getByRole('menuitem', { name: '关闭左侧标签' }).click();
  await expect(tabs.getByRole('link', { name: '基础表单', exact: true })).toHaveCount(0);
  await expect(table).toBeVisible();
  await table.press('Shift+F10');
  await page.getByRole('menuitem', { name: '关闭右侧标签' }).click();
  await expect(users).toHaveCount(0);
  await expect(page).toHaveURL(/\/components\/tables$/);
  await table.press('Shift+F10');
  await expect(page.getByRole('menuitem', { name: '关闭全部' })).toHaveAttribute(
    'data-disabled',
    '',
  );
  await page.keyboard.press('Escape');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const maximize = page.getByRole('button', { name: '最大化内容区', exact: true });
    await maximize.click();
    await expect(tabs).toBeHidden();
    await expect(page.locator('header').first()).toBeHidden();
    const restore = page.getByRole('button', { name: '退出内容全屏' });
    await expect(restore).toBeFocused();
    await restore.press('Escape');
    await expect(maximize).toBeFocused();
    await expect(table).toBeVisible();
  }
  await table.press('Shift+F10');
  await page.getByRole('menuitem', { name: '取消固定' }).click();
  await expect(tabs.getByRole('button', { name: /关闭.*基础表格/ })).toBeVisible();
});

test('a slow route keeps the current page visible and finishes its progress indicator', async ({
  page,
}) => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname.endsWith('/BasicTablePage.vue'),
    async (request) => {
      await waiting;
      await request.continue();
    },
  );
  const progress = page.getByRole('progressbar', { name: '页面加载中' });
  try {
    await page
      .getByRole('navigation', { name: '主导航' })
      .getByRole('button', { name: '表格', exact: true })
      .press('ArrowRight');
    await page
      .getByRole('navigation', { name: '主导航' })
      .getByRole('link', { name: '基础表格' })
      .click();
    await expect(progress).toBeVisible();
    await expect(page.getByRole('heading', { name: '首页', level: 1 })).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole('heading', { name: '基础表格', level: 1 })).toBeVisible();
  await expect(progress).toBeHidden();
});

// AI modified: all three menu surfaces use the same source tree and trusted destinations.
test('two-level menus work in the sidebar, flyout, search and mobile drawer', async ({ page }) => {
  const breadcrumb = page.getByRole('navigation', { name: '面包屑', exact: true });
  await expect(breadcrumb.getByRole('link', { name: '工作空间' })).toHaveAttribute('href', '/');
  const sidebar = page.locator('#app-sidebar');
  const resources = sidebar.getByRole('button', { name: '项目资料', exact: true });
  await resources.focus();
  await resources.press('ArrowRight');
  const license = sidebar.getByRole('link', { name: '开源许可证', exact: true });
  await expect(sidebar.getByRole('link', { name: '项目信息', exact: true })).toBeFocused();
  await license.focus();
  await license.press('ArrowLeft');
  await expect(resources).toBeFocused();
  await expect(resources).toHaveAttribute('aria-expanded', 'false');
  await resources.press('ArrowRight');
  const repository = sidebar.getByRole('link', { name: '项目仓库', exact: true });
  await expect(repository).toHaveAttribute('href', 'https://github.com/guoxk-me/gvueter-lite');
  await expect(repository).toHaveAttribute('rel', /noopener/);
  await license.press('Enter');
  await expect(page).toHaveURL(/\/resources\/license$/);
  const frame = page.frameLocator('iframe[title="开源许可证"]');
  await expect(frame.locator('body')).toContainText('MIT License');
  await expect(breadcrumb).toContainText('项目资料');
  const groupCrumb = breadcrumb.getByRole('button', { name: '浏览项目资料菜单' });
  await groupCrumb.press('Enter');
  const groupMenu = page.getByRole('dialog', { name: '项目资料', exact: true });
  await expect(groupMenu.getByRole('option')).toHaveCount(3);
  await groupMenu.getByRole('combobox').fill('项目仓库');
  await expect(groupMenu.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(groupCrumb).toBeFocused();

  await page.getByRole('button', { name: '折叠侧栏', exact: true }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  const forms = sidebar.getByRole('button', { name: '表单', exact: true });
  const basicForm = sidebar.getByRole('link', { name: '基础表单', exact: true });
  await forms.press('ArrowRight');
  await expect(basicForm).toBeFocused();
  await basicForm.press('ArrowLeft');
  await expect(forms).toBeFocused();
  await expect(forms).toHaveAttribute('aria-expanded', 'false');
  await forms.press('ArrowDown');
  await expect(basicForm).toBeFocused();
  await basicForm.press('Escape');
  await expect(forms).toBeFocused();

  await page.getByRole('button', { name: '搜索菜单', exact: true }).click();
  await page.getByRole('combobox', { name: '菜单名称' }).fill('项目资料');
  const results = page.getByRole('dialog');
  await expect(results.getByRole('option')).toHaveCount(3);
  await expect(results.getByRole('option', { name: /开源许可证/ })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '打开导航菜单', exact: true }).click();
  await expect(license).toBeVisible();
  await license.click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

// AI modified: preview routes behave like normal pages while genuine failures stay outside the tab strip.
test('result actions and exception previews follow the grouped navigation', async ({ page }) => {
  const sidebar = page.getByRole('navigation', { name: '主导航' });
  await sidebar.getByRole('button', { name: '操作结果', exact: true }).click();
  await sidebar.getByRole('link', { name: '申请已归档', exact: true }).click();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: '采购申请已归档' })).toBeVisible();
  await main.getByRole('link', { name: '查看详情' }).click();
  await expect(main.getByText('PO-2026-0418', { exact: true }).first()).toBeVisible();
  await sidebar.getByRole('link', { name: '提交失败', exact: true }).click();
  await expect(main.getByText('提交前检查')).toBeVisible();
  await main.getByRole('link', { name: '返回修改' }).click();
  await expect(page).toHaveURL(/\/components\/forms$/);
  const crumbs = page.getByRole('navigation', { name: '面包屑' });
  await expect(crumbs.getByRole('button', { name: /浏览.*菜单/ })).toHaveCount(1);
  await expect(crumbs).toContainText('表单');
  await sidebar.getByRole('button', { name: '异常状态', exact: true }).click();
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  for (const code of [403, 404, 500]) {
    const path = '/examples/exception/' + code;
    await sidebar.locator('a[href="' + path + '"]').click();
    await expect(main.getByText(String(code), { exact: true })).toBeVisible();
    await expect(tabs.locator('a[aria-current="page"]')).toHaveAttribute('href', path);
  }
  const tabCount = await tabs.getByRole('link').count();
  await page.goto('/no-such-page');
  await expect(main.getByText('404', { exact: true })).toBeVisible();
  await expect(tabs.getByRole('link')).toHaveCount(tabCount);
  await expect(tabs.locator('a[href="/no-such-page"]')).toHaveCount(0);
});

test('project details expose current catalog versions on a narrow English dark layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: '打开导航菜单', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: '导航菜单' });
  await drawer.getByRole('button', { name: '项目资料' }).click();
  await drawer.getByRole('link', { name: '项目信息', exact: true }).click();
  await expect(page).toHaveURL(/\/about$/);
  await page.getByRole('button', { name: '切换为 English', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  const main = page.getByRole('main');
  await expect(main.getByText('v' + manifest.version, { exact: true })).toBeVisible();
  const workspace = readFileSync(new URL('../../pnpm-workspace.yaml', import.meta.url), 'utf8');
  for (const [tab, dependency] of [
    ['Production', 'vue'],
    ['Development', 'vite'],
  ] as const) {
    await main.getByRole('tab', { name: tab }).click();
    const dependencyRow = main
      .getByRole('tabpanel')
      .locator('div')
      .filter({ has: page.getByText(dependency, { exact: true }) })
      .last();
    const version = (await dependencyRow.locator('dd').innerText()).trim();
    expect(version).toBeTruthy();
    expect(version).not.toContain('catalog:');
    expect(workspace).toContain("'" + dependency + "': '" + version + "'");
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await main.getByRole('link', { name: 'Open-source license' }).click();
  await expect(page).toHaveURL(/\/resources\/license$/);
});
