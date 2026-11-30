import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('用户名').fill(username);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test('super admin can manage custom roles and system role stays protected', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/roles');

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
  await drawer.getByRole('button', { name: '保存' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.locator('tbody tr', { hasText: 'qa_auditor' })).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: '质量审计员' })).toBeVisible();

  const newRoleRow = page.locator('tbody tr', { hasText: 'qa_auditor' });
  await newRoleRow.getByRole('button', { name: /删除/ }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: '删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'qa_auditor' })).toHaveCount(0);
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
  await tempDialog.getByRole('button', { name: '完成' }).click();
  await expect(tempDialog).toBeHidden();

  const createdRow = page.locator('tbody tr', { hasText: 'zhao.yun' });
  await expect(createdRow).toBeVisible();
  await expect(createdRow).toContainText('待改密');

  await createdRow.getByRole('button', { name: /删除/ }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: '删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'zhao.yun' })).toHaveCount(0);
});

test('non-super-admin does not see system menu and is redirected to /forbidden', async ({
  page,
}) => {
  await signIn(page, 'other-user', 'demo-only');
  const sidebar = page.locator('#app-sidebar');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByText('系统管理')).toHaveCount(0);

  await page.goto('/system/users');
  await expect(page).toHaveURL(/\/forbidden$/);
  await expect(page.getByText('没有权限访问此页面')).toBeVisible();

  await page.goto('/system/sessions');
  await expect(page).toHaveURL(/\/forbidden$/);

  await page.goto('/system/audit-logs');
  await expect(page).toHaveURL(/\/forbidden$/);
});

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
});
