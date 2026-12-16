import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('用户名').fill(username);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('header h1')).toHaveText('首页');
}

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

// AI modified: saving from a focused editor must validate without submitting another tab's form.
test('user drawer handles both save shortcuts through the usual validation', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/users');
  await page.getByRole('button', { name: '新增用户' }).click();
  const drawer = page.getByRole('dialog');
  const field = drawer.getByRole('textbox').first();
  await field.focus();
  await field.press('Control+s');
  await expect(drawer.getByRole('alert').first()).toBeVisible();
  await field.fill('shortcut_demo');
  await field.press('Meta+s');
  await expect(field).toHaveValue('shortcut_demo');
  await expect(drawer).toBeVisible();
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

test('non-super-admin does not see the system menu', async ({ page }) => {
  await signIn(page, 'other-user', 'demo-only');
  const sidebar = page.locator('#app-sidebar');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByText('系统管理')).toHaveCount(0);
});

// AI modified: each direct entry restores the app and session, so give each route its own test deadline.
for (const section of ['users', 'roles']) {
  test(`non-super-admin is redirected from /system/${section} to /forbidden`, async ({ page }) => {
    await signIn(page, 'other-user', 'demo-only');
    await page.goto(`/system/${section}`);
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByText('没有权限访问此页面')).toBeVisible();
  });
}

for (const [path, heading] of [['/profile', '个人中心']] as const) {
  test(`non-super-admin can open ${path} directly`, async ({ page }) => {
    await signIn(page, 'other-user', 'demo-only');
    await page.goto(path);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  });
}

test('column visibility and width survive reload and CSV uses the visible fields', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/users');
  await page.getByRole('button', { name: '视图', exact: true }).click();
  const view = page.getByRole('dialog');
  await view.getByRole('checkbox', { name: '显示邮箱' }).uncheck();
  const width = view.getByRole('spinbutton', { name: '角色列宽' });
  await width.fill('210');
  await width.press('Enter');
  await view.getByRole('button', { name: '完成' }).click();
  await page.reload();
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader', { name: '角色' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: '邮箱' })).toHaveCount(0);
  await page.getByRole('button', { name: '视图', exact: true }).click();
  await expect(width).toHaveValue('210');
  await view.getByRole('button', { name: '完成' }).click();
  await page.getByRole('button', { name: '导出 CSV' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /全部筛选结果/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  const contents = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of contents) chunks.push(Buffer.from(chunk));
  const csv = Buffer.concat(chunks).toString('utf8');
  expect(csv).toContain('lin.wei');
  expect(csv.split('\r\n')[0]).not.toContain('邮箱');
});

test.describe('mobile user pagination', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('page size options support touch and keyboard selection', async ({ page }) => {
    await signIn(page, 'admin', '123456');
    await page.goto('/system/users');
    const picker = page.getByRole('combobox', { name: '每页条数' });
    await picker.tap();
    const options = page.getByRole('listbox').getByRole('option');
    await expect(options).toHaveText(['10 条／页', '20 条／页', '50 条／页']);
    // AI modified: measure the touch target after the panel's entrance animation settles.
    await expect
      .poll(() => options.first().evaluate((node) => node.getBoundingClientRect().height))
      .toBeGreaterThanOrEqual(44);
    await expect(options.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(options.last()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(picker).toContainText('50');
    await picker.tap();
    await options.first().tap();
    await expect(picker).toContainText('10');
  });
});
