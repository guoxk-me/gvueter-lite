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

  await page.goto('/system/dicts');
  await expect(page).toHaveURL(/\/forbidden$/);

  await page.goto('/system/announcements');
  await expect(page).toHaveURL(/\/forbidden$/);

  await page.goto('/system/files');
  await expect(page).toHaveURL(/\/forbidden$/);

  await page.goto('/system/departments');
  await expect(page).toHaveURL(/\/forbidden$/);

  // Non-super-admin CAN access personal notifications inbox and profile center
  await page.goto('/notifications');
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole('heading', { name: '站内通知', level: 1 })).toBeVisible();

  await page.goto('/profile');
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { name: '个人中心', level: 1 })).toBeVisible();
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

test('super admin can manage dictionary types and items in master-detail layout', async ({
  page,
}) => {
  await signIn(page, 'admin', '123456');
  await page.goto('/system/dicts');

  await expect(page.getByRole('heading', { name: '数据字典', level: 1 })).toBeVisible();
  await expect(page.getByText('priority_level').first()).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'high' })).toBeVisible();

  await page.getByRole('button', { name: '新增类型' }).click();
  const typeDrawer = page.getByRole('dialog');
  await typeDrawer.getByLabel('字典编码').fill('ticket_source');
  await typeDrawer.getByLabel('字典名称').fill('工单来源');
  await typeDrawer.getByRole('button', { name: '保存' }).click();
  await expect(typeDrawer).toBeHidden();
  await expect(page.getByText('ticket_source').first()).toBeVisible();

  await page.getByRole('button', { name: '新增字典项' }).click();
  const itemDrawer = page.getByRole('dialog');
  await itemDrawer.getByLabel('显示标签').fill('网页提交');
  await itemDrawer.getByLabel('键值').fill('web_portal');
  await itemDrawer.getByRole('button', { name: '保存' }).click();
  await expect(itemDrawer).toBeHidden();

  const createdItemRow = page.locator('tbody tr', { hasText: 'web_portal' });
  await expect(createdItemRow).toBeVisible();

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

  await bellTrigger.click();
  await expect(page.getByText('欢迎使用站内通知中心')).toBeVisible();
  await page.getByRole('button', { name: /欢迎使用站内通知中心/ }).click();

  const detailDialog = page.getByRole('dialog');
  await expect(detailDialog).toBeVisible();
  await detailDialog.getByRole('button', { name: '关闭' }).click();
  await expect(page.getByTestId('notifications-badge')).toHaveCount(0);

  // 2. Super admin publishes a new announcement consuming notice_type dictionary
  await page.locator('#app-sidebar').getByRole('link', { name: '公告管理' }).click();
  await expect(page.getByRole('heading', { name: '公告管理', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: '发布公告' }).click();
  const drawer = page.getByRole('dialog');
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
  await rowToWithdraw.getByRole('button', { name: /撤回删除/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '撤回删除' }).click();
  await expect(page.locator('tbody tr', { hasText: 'v1.3 系统维护通知' })).toHaveCount(0);
  await expect(page.getByTestId('notifications-badge')).toHaveCount(0);
});

test('super admin can upload, inspect, and delete files in file storage page', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.locator('#app-sidebar').getByRole('link', { name: '文件存储' }).click();

  await expect(page.getByRole('heading', { name: '文件存储', level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: '系统架构说明.pdf' })).toBeVisible();

  await page.getByRole('button', { name: '上传文件' }).click();
  const uploadDialog = page.getByRole('dialog');
  await expect(uploadDialog).toBeVisible();

  await uploadDialog.locator('input[type="file"]').setInputFiles({
    name: 'release-notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Gvueter Lite release notes', 'utf8'),
  });
  await expect(uploadDialog).toBeHidden();

  const uploadedRow = page.locator('tbody tr', { hasText: 'release-notes.txt' });
  await expect(uploadedRow).toBeVisible();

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
});

test('super admin can manage department tree and inspect subtree members', async ({ page }) => {
  await signIn(page, 'admin', '123456');
  await page.locator('#app-sidebar').getByRole('link', { name: '组织架构' }).click();

  await expect(page.getByRole('heading', { name: '组织架构', level: 1 })).toBeVisible();
  await expect(page.getByText('研发中心').first()).toBeVisible();
  await expect(page.locator('tbody tr', { hasText: 'lin.wei' })).toBeVisible();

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

  // Delete the newly created leaf department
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

  // Upload a 1x1 PNG avatar via FileUploadTrigger -> /api/files/upload
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  await page.locator('aside input[type="file"]').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: pngBytes,
  });
  await expect(page.getByTestId('profile-avatar-image')).toBeVisible();

  // Update display name in Basic Info tab
  await page.getByLabel('显示名称').fill('超级管理员Pro');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('heading', { name: '超级管理员Pro', level: 2 })).toBeVisible();

  // Switch to Personal Activity tab and verify own audit entries render
  await page.getByRole('button', { name: '近期活动' }).click();
  await expect(page.getByText('账号登录')).toBeVisible();
});
