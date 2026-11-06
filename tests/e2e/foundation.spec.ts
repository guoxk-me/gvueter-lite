import { expect, test } from '@playwright/test';
// AI modified: shell regressions now enter through the Mock login instead of a hard-coded identity.
test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('demo-user');
  await page.getByLabel('密码', { exact: true }).fill('demo-only');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '首页', exact: true })).toBeVisible();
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
    if (new URL(request.url()).pathname.startsWith('/api/')) businessRequests.push(request.url());
  });
  await page.goto('/examples/forms?mode=first');
  await expect(page.getByRole('heading', { name: '表单示例', exact: true })).toBeVisible();
  const sidebar = page.getByRole('navigation', { name: '主导航' });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  const crumbs = page.getByRole('navigation', { name: '面包屑' });
  await sidebar.getByRole('link', { name: '联系人管理', exact: true }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await page.goBack();
  await expect(crumbs).toContainText('表单示例');
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('表单示例');
  await page.goForward();
  await expect(page.getByRole('heading', { name: '联系人管理', exact: true })).toBeVisible();
  await tabs.getByRole('button', { name: '关闭联系人管理标签' }).click();
  await expect(page).toHaveURL(/\/examples\/forms\?mode=first$/);
  await tabs.getByRole('button', { name: '关闭表单示例标签' }).click();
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
  await page.goto('/contacts');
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
  await expect(nav.getByRole('link', { name: '表单示例', exact: true })).toHaveCSS(
    'height',
    '36px',
  );
  await nav.getByRole('button', { name: '系统管理', exact: true }).click();
  await page.getByRole('button', { name: '折叠侧栏' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  expect(await toggleSeamOffset()).toBe(0);
  const group = nav.getByRole('button', { name: '组件示例', exact: true });
  await group.hover();
  await expect(nav.getByRole('link', { name: '表单示例', exact: true })).toBeVisible();
  // AI modified: pausing inside the detached flyout gap must survive the delayed pointer-leave close.
  const groupBounds = await group.boundingBox();
  await page.mouse.move(76, groupBounds!.y + 20);
  await page.waitForTimeout(200);
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  await page.mouse.move(500, 500);
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await group.hover();
  await expect(nav.getByRole('link', { name: '表单示例', exact: true })).toBeVisible();
  await page.screenshot({
    path: `/private/tmp/gvueter-shell-collapsed-${test.info().project.name}.png`,
  });
  await nav.getByRole('link', { name: '表单示例', exact: true }).click();
  await expect(page.getByRole('heading', { name: '表单示例', exact: true })).toBeVisible();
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
  await page.getByRole('combobox', { name: '菜单名称' }).fill('联系人');
  await page.getByRole('combobox', { name: '菜单名称' }).press('Enter');
  await expect(page.getByRole('heading', { name: '联系人管理', exact: true })).toBeVisible();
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
    path: `/private/tmp/gvueter-shell-settings-${test.info().project.name}.png`,
  });
  await preferences.getByRole('switch', { name: '折叠侧边菜单' }).click();
  await expect(page.locator('aside[aria-label="侧边菜单"]')).toHaveCSS('width', '72px');
  await page.keyboard.press('Escape');
  await expect(preferences).toBeHidden();
  await expect(settings).toBeFocused();
  await page.reload();
  await expect(sidebar).toHaveCSS('width', '224px');
  await expect(page.getByRole('navigation', { name: '已打开的页面' })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
  await page.locator('main').evaluate((element) => {
    element.scrollTop = 200;
  });
  expect(await header.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);
  await page.setViewportSize({ width: 900, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1120);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator('main').evaluate((element) => {
    element.scrollTop = 0;
  });
  // AI modified: capture a nested route with multiple tabs to review the complete shell hierarchy.
  await nav.getByRole('link', { name: '表单示例', exact: true }).click();
  await nav.getByRole('link', { name: '表格示例', exact: true }).click();
  await expect(page.getByRole('heading', { name: '表格示例', exact: true })).toBeVisible();
  await page.mouse.move(1100, 800);
  await page.screenshot({
    path: `/private/tmp/gvueter-shell-${test.info().project.name}.png`,
    animations: 'disabled',
  });
});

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
    const group = sidebar.querySelector<HTMLButtonElement>('button[aria-label="组件示例"]')!;
    const submenu = document.getElementById('inline-menu-components')!;
    const link = submenu.querySelector('a')!;
    const frameAfter = (duration: number) =>
      new Promise<void>((resolve) => {
        const started = performance.now();
        function frame() {
          if (performance.now() - started >= duration) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    toggle.click();
    await frameAfter(70);
    const midwayWidth = sidebar.getBoundingClientRect().width;
    const hiddenDuringCollapse = submenu.closest('[inert]') !== null;
    toggle.click();
    await frameAfter(280);
    const restoredWidth = sidebar.getBoundingClientRect().width;
    group.click();
    await frameAfter(60);
    const midwayHeight = submenu.getBoundingClientRect().height;
    const hiddenDuringClose = submenu.closest('[inert]') !== null;
    group.click();
    await frameAfter(240);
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
  await page.goto('/examples/forms');
  const navigation = page.getByRole('navigation', { name: '主导航' });
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await navigation.getByRole('link', { name: '联系人管理', exact: true }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  const form = tabs.getByRole('link', { name: '表单示例', exact: true });
  const bounds = await form.locator('..').boundingBox();
  await page.mouse.click(bounds!.x + 4, bounds!.y + bounds!.height / 2);
  await expect(page).toHaveURL(/\/examples\/forms$/);
  await tabs.getByRole('link', { name: '首页', exact: true }).locator('svg').click();
  await expect(page).toHaveURL(/\/$/);
  await tabs.getByRole('button', { name: '关闭联系人管理标签' }).press('Enter');
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();
  await form.click();
  await tabs.getByRole('button', { name: '关闭表单示例标签' }).press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(tabs.getByRole('link', { name: '首页', exact: true })).toBeFocused();

  await navigation.getByRole('link', { name: '表单示例', exact: true }).click();
  await expect(page).toHaveURL(/\/examples\/forms$/);
  await navigation.getByRole('link', { name: '联系人管理', exact: true }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await form.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '关闭当前', exact: true }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(tabs.getByRole('link', { name: '联系人管理', exact: true })).toBeFocused();
  await tabs.getByRole('link', { name: '联系人管理', exact: true }).press('Shift+F10');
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
  await page.goto('/examples/tables');
  const search = page.getByRole('button', { name: '搜索菜单', exact: true });
  await search.press('ControlOrMeta+k');
  const query = page.getByRole('combobox', { name: '菜单名称' });
  const dialog = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  await expect(query).toBeFocused();
  await expect(dialog).toHaveCSS('transform', 'none');
  const inputTop = (await query.boundingBox())!.y;
  await query.fill('管理');
  await expect(page.getByRole('option', { selected: true })).toContainText('联系人管理');
  await query.press('ArrowDown');
  await expect(page.getByRole('option', { selected: true })).toContainText('用户管理');
  await query.press('ArrowUp');
  await expect(page.getByRole('option', { selected: true })).toContainText('联系人管理');
  await query.press('ArrowUp');
  await expect(page.getByRole('option', { selected: true })).toContainText('角色管理');
  await expect(query).toBeFocused();
  expect((await query.boundingBox())!.y).toBeCloseTo(inputTop, 1);
  await query.fill('不存在');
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
  await expect(page).toHaveURL(/\/examples\/tables$/);
  await page.screenshot({
    path: `/private/tmp/gvueter-search-refined-${test.info().project.name}.png`,
  });
  await query.press('Enter');
  await expect(page).toHaveURL(/\/system\/users$/);
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();

  await page.setViewportSize({ width: 1280, height: 360 });
  await search.click();
  await query.press('ArrowUp');
  const selected = page.getByRole('option', { selected: true });
  await expect(selected).toContainText('角色管理');
  await expect(selected).toBeInViewport();
  await expect(page.getByText('↑ ↓ 选择 · Enter 打开 · Esc 关闭')).toBeInViewport();
  await selected.click();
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
  await page.goto('/examples/tables');
  const search = page.getByRole('button', { name: '搜索菜单', exact: true });
  const dialog = page.getByRole('dialog', { name: '搜索菜单', exact: true });
  await page.getByRole('heading', { name: '表格示例', exact: true }).click();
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
  const fullscreen = page.getByRole('button', { name: '全屏显示', exact: true });
  const settings = page.getByRole('button', { name: '显示偏好', exact: true });
  await fullscreen.hover();
  await expect(page.getByRole('tooltip')).toHaveText('全屏显示');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.mouse.move(600, 400);
  await page.getByRole('button', { name: '搜索菜单', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(fullscreen).toBeFocused();
  await expect(page.getByRole('tooltip')).toHaveText('全屏显示');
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
