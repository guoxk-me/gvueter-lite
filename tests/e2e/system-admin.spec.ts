import brand from '../../src/config/brand-defaults.json' with { type: 'json' };
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('用户名').fill(username);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('header h1')).toHaveText('首页');
}

test('scheduled jobs support UTC editing, manual execution and filtered history', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/jobs');
  await expect(page.locator('tbody tr')).toHaveCount(4);
  await page.getByRole('button', { name: '导出 CSV' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^当前页/ }).click();
  const csv = await readFile((await (await download).path())!, 'utf8');
  expect(csv.split(/\r?\n/)[0]).toMatch(/任务.*UTC Cron.*启用/);
  expect(csv.split(/\r?\n/).find((line) => line.includes('cleanup_expired_sessions'))).toContain(
    '启用',
  );
  const row = page.getByRole('row').filter({ hasText: 'cleanup_expired_sessions' });
  await row.getByRole('button', { name: /编辑配置/ }).click();
  const editor = page.getByRole('dialog');
  const preset = editor.getByRole('combobox', { name: '周期预设' });
  await preset.focus();
  await preset.press('Enter');
  await expect(page.getByRole('option')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await preset.click();
  await page.getByRole('option', { name: '每小时', exact: true }).click();
  await expect(editor.getByLabel('UTC Cron', { exact: true })).toHaveValue('0 * * * *');
  await editor.getByLabel('保留天数', { exact: true }).fill('9');
  await editor.getByRole('button', { name: /保存/ }).click();
  await expect(editor).toBeHidden();
  await expect(row).toContainText('0 * * * *');
  await expect(row.getByText('9', { exact: true })).toBeVisible();
  await row.getByRole('button', { name: /立即执行/ }).click();
  const confirm = page.getByRole('alertdialog');
  await confirm.getByRole('button', { name: '立即执行', exact: true }).click();
  await expect(confirm.getByRole('button').last()).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await row.getByRole('button', { name: /执行记录/ }).click();
  const history = page.getByRole('dialog');
  await expect(history.getByText('admin', { exact: true })).toBeVisible();
  await history.getByRole('combobox', { name: '执行状态' }).click();
  await page.getByRole('option', { name: '失败', exact: true }).click();
  await history.getByRole('button', { name: '查询', exact: true }).click();
  await expect(history.getByText('admin', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(history).toBeHidden();
});
test('scheduled job presets are touch-sized and validate custom UTC expressions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'admin', '123456');
  await page.goto('/system/jobs');
  const row = page.getByRole('row').filter({ hasText: 'cleanup_job_runs' });
  await row.getByRole('button', { name: /编辑配置/ }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: '周期预设' }).click();
  const custom = page.getByRole('option', { name: '自定义', exact: true });
  await expect
    .poll(async () => (await custom.boundingBox())?.height ?? 0)
    .toBeGreaterThanOrEqual(44);
  await custom.click();
  const cron = drawer.getByLabel('UTC Cron', { exact: true });
  await cron.fill('0 0 30 2 *');
  await drawer.getByRole('button', { name: /保存/ }).click();
  await expect(cron).toHaveAttribute('aria-invalid', 'true');
  await expect(cron).toBeFocused();
  await cron.fill('0 3 * * 1');
  await drawer.getByRole('button', { name: /保存/ }).click();
  await expect(drawer).toBeHidden();
  await row.getByRole('button', { name: /执行记录/ }).click();
  const history = page.getByRole('dialog');
  await history.getByRole('combobox', { name: '执行状态' }).click();
  const option = page.getByRole('option', { name: '运行中', exact: true });
  await expect
    .poll(async () => (await option.boundingBox())?.height ?? 0)
    .toBeGreaterThanOrEqual(44);
  await option.click();
});
test('scheduled jobs deny direct navigation for a standard account', async ({ page }) => {
  await signIn(page, 'lin.wei', 'demo-only');
  await page.goto('/system/jobs');
  await expect(page).toHaveURL(/\/forbidden$/);
});

test('super admin can manage custom roles and system role stays protected', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  // AI modified: keep the dashboard cache alive while the role is created in another tab.
  const roleTotal = page
    .getByText('角色数量', { exact: true })
    .locator('../..')
    .locator('.tabular-nums');
  await expect(roleTotal).toHaveText(/^\d+$/);
  const initialTotal = Number(await roleTotal.textContent());
  const rolesLink = page.locator('#app-sidebar').getByRole('link', { name: '角色管理' });
  await rolesLink.click();

  await expect(page.getByRole('heading', { name: '角色管理', level: 1 })).toBeVisible();
  await expect(page.getByText('super_admin')).toBeVisible();

  const superAdminRow = page.locator('tbody tr', { hasText: 'super_admin' });
  await expect(superAdminRow.getByRole('button', { name: /编辑/ })).toBeDisabled();
  await expect(superAdminRow.getByRole('button', { name: /删除/ })).toBeDisabled();

  await page.getByRole('button', { name: '新增角色' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('heading', { name: '新增角色' })).toBeVisible();
  await drawer.getByLabel('角色编码').fill('qa_auditor');
  await drawer.getByLabel('角色名称').fill('质量审计员');
  await drawer.getByLabel('说明').fill('负责核验联系人与组件质量');
  const scope = drawer.getByLabel('数据范围', { exact: true });
  await scope.focus();
  await scope.press('Enter');
  const choices = page.getByRole('listbox').getByRole('option');
  await expect(choices).toHaveCount(5);
  await expect(choices.first()).toHaveText('全部数据');
  await expect(choices.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(choices.last()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(choices.nth(3)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(scope).toHaveText('仅本人');
  await drawer.getByText('组件中心 · 访问组件中心').click();
  let listReads = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      request.method() === 'GET' &&
      url.pathname === '/api/roles' &&
      url.searchParams.get('pageSize') !== '1'
    )
      listReads++;
  });
  await drawer.getByRole('button', { name: '保存' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.locator('tbody tr', { hasText: 'qa_auditor' })).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: '质量审计员' })).toBeVisible();

  expect(listReads).toBe(1);
  await page
    .getByRole('navigation', { name: '已打开的页面' })
    .getByRole('link', { name: '首页', exact: true })
    .click();
  await expect(roleTotal).toHaveText(String(initialTotal + 1));
  await rolesLink.click();

  const newRoleRow = page.locator('tbody tr', { hasText: 'qa_auditor' });
  await newRoleRow.getByRole('button', { name: /删除/ }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: '删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'qa_auditor' })).toHaveCount(0);
});

test.describe('role scope on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('opens five touch-sized choices and applies the selected scope', async ({ page }) => {
    await signIn(page, 'admin', '123456');
    await page.goto('/system/roles');
    await page.getByRole('button', { name: '新增角色' }).tap();
    const scope = page.getByRole('dialog').getByLabel('数据范围', { exact: true });
    await scope.tap();
    const choices = page.getByRole('listbox').getByRole('option');
    await expect(choices).toHaveCount(5);
    await expect
      .poll(() =>
        choices.evaluateAll((options) =>
          Math.min(...options.map((option) => option.getBoundingClientRect().height)),
        ),
      )
      .toBeGreaterThanOrEqual(44);
    await choices.getByText('仅本人', { exact: true }).tap();
    await expect(scope).toHaveText('仅本人');
  });
});

test('returning from a row editor restores focus and keeps the horizontal scroll position', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await signIn(page, 'admin', '123456');
  await page.goto('/system/users');
  const table = page.locator('[data-slot="table-container"]');
  const editButton = table.getByRole('button', { name: '编辑 系统管理员', exact: true });
  await expect(editButton).toBeVisible();
  expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(45);
  for (const offset of [0, 45]) {
    await table.evaluate((el, left) => (el.scrollLeft = left), offset);
    // AI modified: click the already-visible pinned action without automation scrolling it into view.
    // The drawer overlay can still receive pointer events during its exit animation.
    await expect
      .poll(() =>
        editButton.evaluate((button) => {
          const box = button.getBoundingClientRect();
          return button.contains(
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          );
        }),
      )
      .toBe(true);
    const bounds = (await editButton.boundingBox())!;
    await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    if (offset === 0) await drawer.getByRole('button', { name: '取消', exact: true }).click();
    else await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(editButton).toBeFocused();
    expect(await table.evaluate((el) => el.scrollLeft)).toBe(offset);
  }
});

test('super admin can create a user, inspect temporary password, and delete the user', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/users');

  await expect(page.getByRole('heading', { name: '用户管理', level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'lin.wei' })).toBeVisible();

  const selfRow = page.locator('tbody tr', { hasText: '系统管理员' });
  await expect(selfRow.getByRole('button', { name: /删除/ })).toBeDisabled();
  // AI modified: the current account uses the personal flow, without issuing an administrative reset.
  await expect(selfRow.getByRole('button', { name: /重置密码/ })).toHaveCount(0);
  await selfRow.getByRole('button', { name: /修改密码/ }).click();
  await expect(page.getByLabel('当前密码', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(selfRow).toBeVisible();

  await page.getByRole('button', { name: '新增用户' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('heading', { name: '新增用户' })).toBeVisible();
  await drawer.getByLabel('用户名').fill('zhao.yun');
  await drawer.getByLabel('姓名').fill('赵云');
  await drawer.getByLabel('邮箱').fill('zhao.yun@example.com');
  await drawer.getByRole('button', { name: '保存' }).click();

  const tempDialog = page.getByRole('dialog', { name: /临时密码/ });
  await expect(tempDialog).toBeVisible();
  await expect(tempDialog.locator('code')).toHaveText(/^Tmp/);
  const temporaryPassword = await tempDialog.locator('code').innerText();
  await tempDialog.getByRole('button', { name: '完成' }).click();
  await expect(tempDialog).toBeHidden();

  const createdRow = page.locator('tbody tr', { hasText: 'zhao.yun' });
  await expect(createdRow).toBeVisible();
  await expect(createdRow).toContainText('待改密');

  async function signOut() {
    await page.getByRole('button', { name: /^个人信息：/ }).click();
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
  }
  await signOut();
  await page.getByLabel('用户名').fill('zhao.yun');
  await page.getByLabel('密码', { exact: true }).fill(temporaryPassword);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByLabel('当前密码', { exact: true }).fill(temporaryPassword);
  const newPassword = 'Updated-Password37';
  await page.getByLabel('新密码', { exact: true }).fill(newPassword);
  await page.getByLabel('确认新密码', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: '确认修改' }).click();
  await expect(page.locator('header h1')).toHaveText('首页');
  await signOut();
  await signIn(page, 'zhao.yun', newPassword);
  await signOut();
  await signIn(page, 'admin', '123456');
  await page.goto('/system/users');
  await expect(createdRow).not.toContainText('待改密');
  await createdRow.getByRole('button', { name: /删除/ }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: '删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'zhao.yun' })).toHaveCount(0);
});

test('renaming a role refreshes its name in the cached user list', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/users');
  const user = page.locator('tbody tr', { hasText: 'lin.wei' });
  await expect(user).toContainText('业务专员');
  const sidebar = page.locator('#app-sidebar');
  await sidebar.getByRole('link', { name: '角色管理' }).click();
  await page
    .locator('tbody tr', { hasText: 'operator' })
    .getByRole('button', { name: /编辑/ })
    .click();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('角色名称').fill('运营协调员');
  await drawer.getByRole('button', { name: '保存' }).click();
  await expect(drawer).toBeHidden();
  await sidebar.getByRole('link', { name: '用户管理' }).click();
  await expect(user).toContainText('运营协调员');
});

test('settings explains temporary passwords for both account creation and reset', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.locator('#app-sidebar').getByRole('link', { name: '系统设置' }).click();
  await expect(page).toHaveURL(/\/system\/settings$/);
  await page.getByLabel('站点名称').fill('运营中心');
  await page.getByRole('button', { name: '关闭系统设置标签' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '继续编辑' }).click();
  await expect(page.getByLabel('站点名称')).toHaveValue('运营中心');
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page).toHaveTitle(/运营中心/);
  await page.reload();
  await expect(page.getByLabel('站点名称')).toHaveValue('运营中心');
  await page.getByRole('button', { name: '恢复默认' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '恢复默认' }).click();
  await expect(page.getByLabel('站点名称')).toHaveValue(brand.name);
  await page.getByRole('tab', { name: '安全策略' }).click();
  const policy = page.getByRole('group', { name: '安全策略' });
  await expect(policy).toContainText('新建账号或重置密码');
  await expect(policy).toContainText('24 小时');
  await expect(policy).toContainText('须设置自己的密码才能进入后台');
  await expect(policy.getByRole('switch')).toHaveCount(0);
  await expect(policy.getByRole('checkbox')).toHaveCount(0);
});

test('non-super-admin does not see the system menu', async ({ page }) => {
  await signIn(page, 'other-user', 'demo-only');
  const sidebar = page.locator('#app-sidebar');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByText('系统管理')).toHaveCount(0);
});

// AI modified: each direct entry restores the app and session, so give each route its own test deadline.
for (const section of [
  'monitor',
  'users',
  'sessions',
  'settings',
  'audit-logs',
  'dicts',
  'announcements',
  'files',
  'departments',
]) {
  test(`non-super-admin is redirected from /system/${section} to /forbidden`, async ({ page }) => {
    await signIn(page, 'other-user', 'demo-only');
    await page.goto(`/system/${section}`);
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByText('没有权限访问此页面')).toBeVisible();
  });
}

for (const [path, heading] of [
  ['/notifications', '站内通知'],
  ['/profile', '个人中心'],
] as const) {
  test(`non-super-admin can open ${path} directly`, async ({ page }) => {
    await signIn(page, 'other-user', 'demo-only');
    await page.goto(path);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  });
}

test('super admin can inspect and revoke global online sessions and open personal devices dialog', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/sessions');

  await expect(page.getByRole('heading', { name: '在线会话', level: 1 })).toBeVisible();
  const operatorSessionRow = page.locator('tbody tr', { hasText: 'lin.wei' });
  await expect(operatorSessionRow).toBeVisible();
  await expect(operatorSessionRow).toContainText('10.12.8.42');

  await operatorSessionRow.getByRole('button', { name: /强制下线/ }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: '强制下线' }).click();
  await expect(page.locator('tbody tr', { hasText: 'lin.wei' })).toHaveCount(0);

  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '在线设备', exact: true }).click();
  const devicesDialog = page.getByRole('dialog', { name: '在线设备管理' });
  await expect(devicesDialog).toBeVisible();
  await expect(devicesDialog).toContainText('当前设备');
  await devicesDialog.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(devicesDialog).toBeHidden();
});

// AI modified: factor changes revoke only this account's other devices, even after a reload.
test('issuing a recovery code revokes other demo devices across reloads', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/profile?tab=devices');
  await expect(page.getByRole('tabpanel')).toContainText('192.168.1.24');
  await page.goto('/profile?tab=security');
  const factors = page.getByRole('region', { name: '账号安全' });
  await factors.getByRole('button', { name: '生成恢复码' }).click();
  await factors.getByLabel('当前密码').fill('123456');
  await factors.getByRole('button', { name: '确认', exact: true }).click();
  await factors.getByRole('button', { name: '我已保存恢复码' }).click();
  await page.goto('/profile?tab=devices');
  const devices = page.getByRole('tabpanel');
  await expect(devices).toContainText('当前设备');
  await expect(devices).not.toContainText('192.168.1.24');
  await page.reload();
  await expect(devices).toContainText('当前设备');
  await expect(devices).not.toContainText('192.168.1.24');
  await page.goto('/system/sessions');
  await expect(page.locator('tbody')).toContainText('10.12.8.42');
  await expect(page.locator('tbody')).not.toContainText('192.168.1.24');
});

// AI modified: the operator's profile must use the signed-in directory identity for both tabs.
test('personal devices and activity follow the operator account', async ({ page }) => {
  await signIn(page, 'lin.wei', 'demo-only');
  await page.goto('/profile?tab=devices');
  const devices = page.getByRole('tabpanel');
  await expect(devices.getByText('10.12.8.42', { exact: true })).toBeVisible();
  await expect(devices.getByText('192.168.1.24', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: '近期活动' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('暂无近期个人活动记录');
});

test('super admin can inspect and filter audit logs and expand detail payload', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/audit-logs');

  await expect(page.getByRole('heading', { name: '审计日志', level: 1 })).toBeVisible();
  const failedRow = page.locator('tbody tr', { hasText: 'unknown.guest' });
  await expect(failedRow).toBeVisible();
  await expect(failedRow).toContainText('失败');

  await failedRow.getByRole('button').first().click();
  await expect(page.getByText('INVALID_CREDENTIALS')).toBeVisible();
  await page.locator('[data-date-trigger]').click();
  await page.getByRole('button', { name: '最近 7 天' }).click();
  const filtered = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith('/audit-logs') &&
      url.searchParams.has('dateFrom') &&
      url.searchParams.has('dateTo')
    );
  });
  await page.getByRole('button', { name: '查询', exact: true }).click();
  const params = new URL((await filtered).url()).searchParams;
  expect(Date.parse(params.get('dateFrom')!)).toBeLessThan(Date.parse(params.get('dateTo')!));
  const keyword = page.getByLabel('关键词', { exact: true });
  await keyword.fill('unknown.guest');
  await keyword.press('Enter');
  await expect(page.locator('tbody tr').filter({ hasText: '系统管理员' })).toHaveCount(0);
  // AI modified: editing the next search should not change which records this export downloads.
  await keyword.fill('unsubmitted');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出筛选结果 (CSV)' }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toBe('audit-logs.csv');
  const contents = await readFile((await csv.path())!, 'utf8');
  expect(contents.charCodeAt(0)).toBe(0xfeff);
  expect(contents).toContain('unknown.guest');
  expect(contents).not.toContain('lin.wei');
});

test('super admin can manage dictionary types and items in master-detail layout', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/dicts');

  await expect(page.getByRole('heading', { name: '数据字典', level: 1 })).toBeVisible();
  await expect(page.getByText('priority_level').first()).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'high' })).toBeVisible();

  const search = page.getByPlaceholder('搜索字典名称或编码');
  await search.fill('notice_type');
  await expect(page.getByText('priority_level')).toHaveCount(0);
  await page.getByRole('button', { name: '新增类型' }).click();
  const typeDrawer = page.getByRole('dialog');
  await typeDrawer.getByLabel('字典编码').fill('ticket_source');
  await typeDrawer.getByLabel('字典名称').fill('工单来源');
  await typeDrawer.getByRole('button', { name: '保存' }).click();
  await expect(typeDrawer).toBeHidden();
  await expect(search).toHaveValue('');
  await expect(page.getByText('ticket_source').first()).toBeVisible();

  await page.getByRole('button', { name: '新增字典项' }).click();
  const itemDrawer = page.getByRole('dialog');
  await itemDrawer.getByLabel('显示标签').fill('网页提交');
  await itemDrawer.getByLabel('键值').fill('web_portal');
  await itemDrawer.getByRole('button', { name: '保存' }).click();
  await expect(itemDrawer).toBeHidden();

  const createdItemRow = page.locator('tbody tr', { hasText: 'web_portal' });
  await expect(createdItemRow).toBeVisible();
  const sort = createdItemRow.getByRole('button', { name: /编辑.*排序/ });
  const originalOrder = await sort.innerText();
  await sort.click();
  await createdItemRow.getByRole('spinbutton').fill('15');
  await createdItemRow.getByRole('button', { name: '取消' }).click();
  await expect(sort).toHaveText(originalOrder);
  await sort.click();
  await createdItemRow.getByRole('spinbutton').fill('17');
  await createdItemRow.getByRole('button', { name: '保存' }).click();
  await expect(sort).toHaveText('17');
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(sort).toHaveText('17');

  await createdItemRow.getByRole('button', { name: /删除/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'web_portal' })).toHaveCount(0);

  await page.getByRole('button', { name: '删除 工单来源' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '删除' }).click();
  await expect(page.getByText('ticket_source')).toHaveCount(0);
});

test('header notification bell, personal inbox, and admin announcements work end to end', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');

  // 1. Header bell shows initial unread badge, opens popover, and marks notification as read
  const bellTrigger = page.locator('[data-shell-trigger="notifications"]');
  await expect(bellTrigger).toBeVisible();
  await expect(page.getByTestId('notifications-badge')).toHaveText('1');
  const menuNotifications = page.locator('#app-sidebar').getByRole('link', { name: '站内通知' });
  await expect(menuNotifications).toHaveAttribute('aria-description', '1');

  await bellTrigger.click();
  const welcomeNotice = page.getByRole('button', { name: /欢迎使用站内通知中心/ });
  await expect(welcomeNotice).toBeVisible();
  await welcomeNotice.click();

  const detailDialog = page.getByRole('dialog');
  await expect(detailDialog).toBeVisible();
  await detailDialog.getByRole('button', { name: '关闭' }).click();
  await expect(page.getByTestId('notifications-badge')).toHaveCount(0);
  await expect(menuNotifications).not.toHaveAttribute('aria-description', /.+/);

  // 2. Super admin publishes a new announcement consuming notice_type dictionary
  await page.locator('#app-sidebar').getByRole('link', { name: '公告管理' }).click();
  await expect(page.getByRole('heading', { name: '公告管理', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: '发布公告' }).click();
  const drawer = page.getByRole('dialog');
  // Verify the recipient options stay tappable at a phone viewport.
  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await drawer.getByRole('radio', { name: '指定用户' }).click();
  await drawer.getByRole('combobox', { name: '目标用户' }).click();
  const recipientSearch = page.locator('[data-combobox-popup] input');
  await recipientSearch.pressSequentially('admin');
  const adminRecipient = page.getByRole('option', { name: /系统管理员.*admin/ });
  await expect(adminRecipient).toBeVisible();
  await expect(page.getByRole('option', { name: /林微/ })).toHaveCount(0);
  await expect
    .poll(async () => (await adminRecipient.boundingBox())?.height ?? 0)
    .toBeGreaterThanOrEqual(44);
  await recipientSearch.press('ArrowDown');
  await recipientSearch.press('Enter');
  // AI modified: selecting all matches of another remote search must preserve the first recipient.
  await recipientSearch.fill('lin.wei');
  await expect(page.getByRole('option', { name: /林微/ })).toBeVisible();
  await page
    .locator('[data-combobox-popup]')
    .getByRole('button', { name: '全选', exact: true })
    .click();
  await recipientSearch.press('Escape');
  await expect(drawer.getByRole('combobox', { name: '目标用户' })).toHaveAttribute(
    'title',
    /admin.*lin.wei/,
  );
  await page.setViewportSize(desktopViewport);
  await drawer.getByLabel('公告标题').fill('v1.3 系统维护通知');
  await drawer
    .getByLabel('公告内容')
    .fill('本周六凌晨 02:00 进行例行数据库维护，预计耗时 15 分钟。');
  await drawer.getByRole('button', { name: '保存' }).click();
  await expect(drawer).toBeHidden();

  const publishedRow = page.locator('tbody tr', { hasText: 'v1.3 系统维护通知' });
  await expect(publishedRow).toBeVisible();
  await expect(page.getByTestId('notifications-badge')).toHaveText('1');

  // 3. Navigate to /notifications via header bell popover and verify the new announcement appears
  await bellTrigger.click();
  await page.getByRole('button', { name: '查看全部通知' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.locator('tbody tr', { hasText: 'v1.3 系统维护通知' })).toBeVisible();

  // 4. Return to /system/announcements and withdraw the announcement
  await page.locator('#app-sidebar').getByRole('link', { name: '公告管理' }).click();
  const rowToWithdraw = page.locator('tbody tr', { hasText: 'v1.3 系统维护通知' });
  await expect(rowToWithdraw).toBeVisible();
  // AI modified: warm a second list before withdrawal to cover cached keyword searches.
  const keyword = page.getByPlaceholder('搜索公告标题或内容');
  const search = page.getByRole('button', { name: '查询', exact: true });
  function waitForAnnouncementList(keyword: string) {
    return page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/admin/announcements' &&
        (url.searchParams.get('keyword') ?? '') === keyword &&
        response.request().method() === 'GET'
      );
    });
  }
  await keyword.fill('v1.3');
  await Promise.all([waitForAnnouncementList('v1.3'), search.click()]);
  await expect(rowToWithdraw).toBeVisible();
  await keyword.fill('');
  await search.click();
  await rowToWithdraw.getByRole('button', { name: /撤回删除/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '撤回删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'v1.3 系统维护通知' })).toHaveCount(0);
  await expect(page.getByTestId('notifications-badge')).toHaveCount(0);
  await keyword.fill('v1.3');
  await Promise.all([waitForAnnouncementList('v1.3'), search.click()]);
  await expect(rowToWithdraw).toHaveCount(0);
});

test('super admin can upload, inspect, and delete files in file storage page', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.locator('#app-sidebar').getByRole('link', { name: '文件存储' }).click();

  await expect(page.getByRole('heading', { name: '文件存储', level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: '系统架构说明.pdf' })).toBeVisible();

  // AI modified: row actions must fit the painted cell even when the table can scroll.
  const actions = page.locator('td[data-column="actions"]').first();
  await expect(actions.getByRole('button')).toHaveCount(4);
  expect(
    await actions.evaluate((cell) => {
      const bounds = cell.getBoundingClientRect();
      return [...cell.querySelectorAll('button')].every((button) => {
        const rect = button.getBoundingClientRect();
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      });
    }),
  ).toBe(true);

  await page.getByRole('button', { name: '上传文件' }).click();
  const uploadDialog = page.getByRole('dialog');
  await expect(uploadDialog).toBeVisible();

  // AI modified: reject an invalid batch before uploading any of its files.
  const fileInput = uploadDialog.locator('input[type="file"]');
  await fileInput.setInputFiles([
    { name: 'queued.txt', mimeType: 'text/plain', buffer: Buffer.from('queued') },
    {
      name: 'oversized.zip',
      mimeType: 'application/zip',
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    },
  ]);
  await expect(uploadDialog.getByRole('alert')).toContainText('oversized.zip');
  await expect(uploadDialog.getByRole('alert')).toContainText('10 MiB');
  await expect(uploadDialog.getByRole('button', { name: '重试' })).toHaveCount(0);
  await expect(page.locator('tbody tr', { hasText: 'queued.txt' })).toHaveCount(0);

  await fileInput.setInputFiles([
    { name: 'completed.txt', mimeType: 'text/plain', buffer: Buffer.from('completed') },
    { name: 'rejected.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') },
  ]);
  await expect(uploadDialog.getByRole('alert')).toContainText('rejected.svg');
  await expect(uploadDialog.getByRole('button', { name: '重试' })).toHaveCount(0);
  const completed = page.locator('tbody tr', { hasText: 'completed.txt' });
  await expect(completed).toHaveCount(0);
  await uploadDialog.getByRole('button', { name: '关闭', exact: true }).last().click();
  await expect(uploadDialog).toBeHidden();
  await page.getByRole('button', { name: '上传文件' }).click();
  await expect(uploadDialog.getByRole('alert')).toHaveCount(0);

  // AI modified: a transport failure in an accepted batch retries only the unfinished file.
  await page.evaluate(() => {
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      const file = body instanceof FormData ? body.get('file') : null;
      if (file instanceof File && file.name === 'retry.txt') {
        XMLHttpRequest.prototype.send = send;
        throw new Error('upload unavailable');
      }
      return send.call(this, body);
    };
  });
  await fileInput.setInputFiles([
    { name: 'completed.txt', mimeType: 'text/plain', buffer: Buffer.from('completed') },
    { name: 'retry.txt', mimeType: 'text/plain', buffer: Buffer.from('retry') },
  ]);
  await expect(uploadDialog.getByRole('alert')).toContainText('1/2');
  await expect(completed).toHaveCount(1);
  await uploadDialog.getByRole('button', { name: '重试' }).click();
  await expect(uploadDialog).toBeHidden();
  await expect(page.locator('tbody tr', { hasText: 'retry.txt' })).toHaveCount(1);
  await expect(completed).toHaveCount(1);
  await page.getByRole('button', { name: '上传文件' }).click();

  await fileInput.setInputFiles({
    name: 'release-notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Gvueter Lite release notes', 'utf8'),
  });
  await expect(uploadDialog).toBeHidden();

  const uploadedRow = page.locator('tbody tr', { hasText: 'release-notes.txt' });
  await expect(uploadedRow).toBeVisible();
  await uploadedRow.getByRole('button', { name: '预览 release-notes.txt' }).click();
  const preview = page.getByRole('dialog');
  await expect(preview.locator('pre')).toHaveText('Gvueter Lite release notes');
  const fileContentEndpoint = await page.evaluate(async () => {
    const url = '/api/files/file-starter-doc/content';
    return [
      (await fetch(url)).status,
      (await fetch(url, { headers: { 'X-Auth-Context': 'prior-account' } })).status,
    ];
  });
  expect(fileContentEndpoint).toEqual([200, 409]);
  await preview.getByRole('button', { name: '关闭', exact: true }).last().click();
  await page.getByRole('button', { name: '预览 系统架构说明.pdf' }).click();
  await expect(preview.locator('iframe')).toHaveAttribute('src', /^blob:/);
  await expect(preview.getByRole('link', { name: '在新窗口打开 PDF' })).toHaveAttribute(
    'href',
    /^blob:/,
  );
  await preview.getByRole('button', { name: '关闭', exact: true }).last().click();
  await page.getByRole('button', { name: '预览 brand-banner.png' }).click();
  await expect
    .poll(() =>
      preview
        .getByRole('img', { name: 'brand-banner.png' })
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await preview.getByRole('button', { name: '关闭', exact: true }).last().click();
  const keyword = page.getByLabel('关键词', { exact: true });
  await keyword.fill('release-notes');
  await keyword.press('Enter');
  await expect(completed).toHaveCount(0);

  await uploadedRow
    .getByRole('button', { name: /更多|删除/ })
    .first()
    .click();
  const menuDelete = page.getByRole('menuitem', { name: '删除' });
  if ((await menuDelete.count()) > 0) {
    await menuDelete.click();
  }
  await page.getByRole('alertdialog').getByRole('button', { name: '删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'release-notes.txt' })).toHaveCount(0);
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expect(completed).toBeVisible();
  await expect(uploadedRow).toHaveCount(0);
});

test('file image preview zooms, rotates and restores the original view', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/files');
  await page.getByRole('button', { name: '预览 brand-banner.png' }).click();
  const preview = page.getByRole('dialog');
  await expect(preview.getByRole('img', { name: 'brand-banner.png' })).toBeVisible();
  await preview.getByRole('button', { name: '放大', exact: true }).click();
  await expect(preview.getByText('200%', { exact: true })).toBeVisible();
  await preview.getByRole('button', { name: '旋转 90°' }).click();
  await expect(preview.getByRole('img')).toHaveAttribute('style', /rotate\(90deg\)/);
  await preview.getByRole('button', { name: '缩小' }).click();
  await preview.getByRole('button', { name: '还原视图' }).click();
  await expect(preview.getByRole('img')).toHaveAttribute('style', /rotate\(0deg\)/);
});

test('file uploads follow the saved size and MIME policy', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/settings');
  await page.getByRole('tab', { name: '上传与存储' }).click();
  const limit = page.locator('#maxFileSizeMb');
  await limit.fill('1');
  await limit.press('Tab');
  await page.getByRole('checkbox', { name: 'text/csv', exact: true }).uncheck();
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByText('设置已保存')).toBeVisible();
  await page.goto('/system/files');
  await page.getByRole('button', { name: '上传文件' }).click();
  const dialog = page.getByRole('dialog');
  const fileInput = dialog.locator('input[type=file]');
  await expect(fileInput).toBeEnabled();
  await expect(dialog).toContainText('单文件上限 1 MiB');
  await expect(fileInput).not.toHaveAttribute('accept', /text\/csv/);
  await fileInput.setInputFiles({
    name: 'big.txt',
    mimeType: 'text/plain',
    buffer: Buffer.alloc(1024 * 1024 + 1),
  });
  await expect(dialog.getByRole('alert')).toContainText('1 MiB');
  await fileInput.setInputFiles({
    name: 'disallowed.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name'),
  });
  await expect(dialog.getByRole('alert')).toContainText('文件类型不在允许范围内');
});

test('moving departments and members preserves concurrent edits and refreshes the user directory', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  const sidebar = page.locator('#app-sidebar');
  await sidebar.getByRole('link', { name: '组织架构' }).click();
  await page.getByRole('button', { name: '移动 运营支持部 的上级部门' }).click();
  const moveDialog = page.getByRole('dialog');
  await expect(moveDialog).toBeVisible();
  // AI modified: simulate another editor saving while the move form holds the previous tree snapshot.
  const status = await page.evaluate(
    async () =>
      (
        await fetch('/api/departments/dept-ops', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'X-Auth-Context': (await (await fetch('/_mock/auth/session')).json()).data.authContext,
          },
          body: JSON.stringify({
            parentId: 'dept-hq',
            name: '运营二部',
            enabled: false,
            description: '并发更新',
            sortOrder: 42,
            leaderName: '周明',
          }),
        })
      ).status,
  );
  expect(status).toBe(200);
  await moveDialog.getByLabel('新上级部门').click();
  const picker = page.locator('[data-tree-select-popup]');
  await picker.getByRole('combobox').fill('研发中心');
  await picker.getByRole('option', { name: '研发中心' }).click();
  await moveDialog.getByRole('button', { name: '保存' }).click();
  await expect(moveDialog).toBeHidden();
  await expect(page.getByRole('button', { name: /^运营二部.*停用/ })).toBeVisible();

  await sidebar.getByRole('link', { name: '用户管理' }).click();
  const userRow = page.locator('tbody tr', { hasText: 'chen.mo' });
  await expect(userRow).toContainText('研发中心');
  await sidebar.getByRole('link', { name: '组织架构' }).click();
  await page.getByRole('button', { name: /^产品设计部/ }).click();
  await page.getByRole('button', { name: '添加成员' }).click();
  const members = page.getByRole('dialog');
  await members.getByRole('checkbox', { name: '陈默 (chen.mo)' }).click();
  await members.getByRole('button', { name: /确认添加/ }).click();
  await expect(members).toBeHidden();
  await sidebar.getByRole('link', { name: '用户管理' }).click();
  await expect(userRow).toContainText('产品设计部');
});

test('member selection across pages stops at 100 and allows replacements', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  // AI modified: exercise the real paginated picker against an isolated mock directory with 101 candidates.
  const seeded = await page.evaluate(async () => {
    const sessionResponse = await fetch('/_mock/auth/session');
    const sessionPayload = (await sessionResponse.json()) as { data?: { authContext?: string } };
    const authContext = sessionPayload.data?.authContext ?? '';
    const responses = await Promise.all(
      Array.from({ length: 101 }, (_, number) =>
        fetch('/api/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Auth-Context': authContext,
          },
          body: JSON.stringify({
            username: `limit-${number}`,
            displayName: `Limit ${number}`,
            roleId: 'role-viewer',
          }),
        }),
      ),
    );
    return responses.every((response) => response.ok);
  });
  expect(seeded).toBe(true);
  await page.locator('#app-sidebar').getByRole('link', { name: '组织架构' }).click();
  await page.getByRole('button', { name: /^产品设计部/ }).click();
  await page.getByRole('button', { name: '添加成员' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('limit-');
  const candidates = dialog.getByRole('checkbox', { name: /Limit/ });
  await expect(candidates).toHaveCount(100);
  await candidates.evaluateAll((boxes) => boxes.forEach((box) => (box as HTMLElement).click()));
  await expect(dialog.getByRole('status')).toContainText('100');
  await dialog.getByRole('button', { name: /更多/ }).click();
  await expect(candidates).toHaveCount(101);
  await expect(candidates.last()).toBeDisabled();
  await candidates.first().click();
  await expect(candidates.last()).toBeEnabled();
  await candidates.last().press('Space');
  await expect(candidates.last()).toBeChecked();
  await expect(candidates.first()).toBeDisabled();
  await dialog.getByRole('button', { name: '确认添加（100）' }).click();
  await expect(dialog).toBeHidden();
});

test('super admin can manage department tree, leaders, members, and reorder', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.locator('#app-sidebar').getByRole('link', { name: '组织架构' }).click();

  await expect(page.getByRole('heading', { name: '组织架构', level: 1 })).toBeVisible();
  await expect(page.getByText('研发中心').first()).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'lin.wei' })).toBeVisible();

  // Collapse & expand all nodes
  await page.getByRole('button', { name: '全部折叠' }).click();
  await expect(page.getByRole('button', { name: /^产品设计部/ })).toHaveCount(0);
  await page.getByRole('button', { name: '全部展开' }).click();
  await expect(page.getByRole('button', { name: /^产品设计部/ })).toBeVisible();

  // Select "产品设计部" -> filters members to lin.wei
  await page.getByRole('button', { name: /^产品设计部/ }).click();
  await expect(page.locator('tbody tr', { hasText: 'lin.wei' })).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toHaveCount(0);

  // Create a new sub-department under 产品设计部
  await page.getByRole('button', { name: '新增子部门', exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('部门编码').fill('ux_lab');
  await drawer.getByLabel('部门名称').fill('体验实验室');
  await drawer.getByRole('button', { name: '保存' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText('体验实验室').first()).toBeVisible();

  // Select 体验实验室 and add chen.mo via Add Members dialog
  await page.getByRole('button', { name: /^体验实验室/ }).click();
  await page.getByRole('button', { name: '添加成员' }).click();
  const addDialog = page.getByRole('dialog');
  await expect(addDialog).toBeVisible();
  await addDialog.getByRole('checkbox', { name: '陈默 (chen.mo)' }).press('Space');
  await addDialog.getByRole('button', { name: /确认添加/ }).click();
  await expect(addDialog).toBeHidden();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toBeVisible();

  // Switch back to 产品设计部 and verify includeChildren toggle filters out child-dept member
  await page.getByRole('button', { name: /^产品设计部\s+\d/ }).click();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toBeVisible();
  await page.getByRole('switch').click();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toHaveCount(0);
  await page.getByRole('switch').click();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toBeVisible();

  // Remove chen.mo from department and confirm they appear under 未分配部门
  await page.getByRole('button', { name: /^体验实验室/ }).click();
  const chenRow = page.locator('tbody tr', { hasText: 'chen.mo' });
  await expect(chenRow).toBeVisible();
  const removeBtn = chenRow.getByRole('button', { name: /更多|移出部门/ }).last();
  const memberCheckbox = chenRow.getByRole('checkbox');
  await memberCheckbox.click();
  await page.getByRole('button', { name: '批量调岗' }).click();
  await expect(page.getByRole('dialog', { name: '调整所属部门' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(memberCheckbox).toBeChecked();
  await page.getByRole('button', { name: '批量移出', exact: true }).click();
  const removal = page.getByRole('dialog');
  await page.evaluate(() => {
    // AI modified: fail the next transfer before dispatch so the selected member can be retried.
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (
      method,
      url,
      async: boolean = true,
      username?: string | null,
      password?: string | null,
    ) {
      if (String(url).endsWith('/departments/members/transfer')) {
        XMLHttpRequest.prototype.open = open;
        throw new Error('transfer unavailable');
      }
      return open.call(this, method, url, async, username, password);
    };
  });
  await removal.getByRole('button', { name: /确认.*批量移出/ }).click();
  await expect(removal.getByRole('alert')).toBeVisible();
  await removal.getByRole('button', { name: '取消' }).click();
  await expect(memberCheckbox).toBeChecked();
  await memberCheckbox.click();
  await removeBtn.click();
  const menuRemove = page.getByRole('menuitem', { name: '移出部门' });
  if ((await menuRemove.count()) > 0) {
    await menuRemove.click();
  }
  await page.getByRole('alertdialog').getByRole('button', { name: '移出部门' }).click();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toHaveCount(0);

  await page.getByRole('button', { name: /^未分配部门/ }).click();
  await expect(page.locator('tbody tr', { hasText: 'chen.mo' })).toBeVisible();

  // Reorder 运营支持部 up among siblings
  await page.getByRole('button', { name: '上移 运营支持部' }).click();

  // Delete the now-empty leaf department
  await page.getByRole('button', { name: '删除 体验实验室' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '删除' }).click();
  await expect(page.getByText('体验实验室')).toHaveCount(0);
});

test('user can open profile center, upload avatar, update display name, and view personal activity', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');

  // Open profile center from bottom-left account popover
  await page.getByRole('button', { name: /个人信息：/ }).click();
  await page.getByRole('button', { name: '个人资料' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { name: '个人中心', level: 1 })).toBeVisible();
  await expect(page.getByText('总部').first()).toBeVisible();
  await expect(page.getByText('全部权限 (manage:all)')).toBeVisible();

  await page.locator('aside [data-slot="file-upload-dropzone"]').evaluate((zone) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['document'], 'document.pdf', { type: 'application/pdf' }));
    zone.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }));
  });
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'PNG' })).toBeVisible();
  await expect(page.getByTestId('profile-avatar-image')).toHaveCount(0);

  // AI modified: the selected right half of a two-color rectangle becomes a square avatar.
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 40;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'red';
    context.fillRect(0, 0, 40, 40);
    context.fillStyle = 'blue';
    context.fillRect(40, 0, 40, 40);
    return canvas.toDataURL().split(',')[1]!;
  });
  const avatar = {
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  };
  const upload = page.locator('aside input[type="file"]');
  await upload.setInputFiles(avatar);
  const crop = page.getByRole('dialog', { name: '裁剪头像' });
  await crop.getByRole('button', { name: '取消' }).click();
  await expect(page.getByTestId('profile-avatar-image')).toHaveCount(0);
  await upload.setInputFiles(avatar);
  await crop.getByRole('slider', { name: '水平位置' }).press('End');
  await expect
    .poll(() =>
      crop.locator('canvas').evaluate((canvas) => {
        if (!(canvas instanceof HTMLCanvasElement)) return [];
        return [
          canvas.width,
          canvas.height,
          ...canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data,
        ];
      }),
    )
    .toEqual([40, 40, 0, 0, 255, 255]);
  await crop.getByRole('button', { name: '上传裁剪后的头像' }).click();
  await expect(page.getByTestId('profile-avatar-image')).toBeVisible();

  // Update display name in Basic Info tab
  await page.getByLabel('显示名称').fill('超级管理员Pro');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('heading', { name: '超级管理员Pro', level: 2 })).toBeVisible();

  // Switch to Personal Activity tab and verify own audit entries render
  await page.getByRole('tab', { name: '近期活动' }).click();
  await expect(page.getByText('账号登录')).toBeVisible();
});
