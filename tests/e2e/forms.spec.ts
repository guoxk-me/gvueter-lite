import { expect, test } from '@playwright/test';
import { chooseOption } from './select-option.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/login?redirect=/components/forms');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/components\/forms$/);
  await expect(page.getByRole('heading', { name: 'SchemaForm 表单示例' })).toBeVisible();
});

test('grouped controls, number invalid draft guard, cross-field rules, conditional omission, and exact JSON payload', async ({
  page,
}) => {
  // All three groups render visibly.
  await expect(page.locator('[data-slot="form-group"]')).toHaveCount(3);

  // Password visibility toggle switches input type and aria-pressed.
  const passwordInput = page.getByLabel('新密码', { exact: true });
  const passwordToggle = page.locator('[data-slot="password-toggle"]').first();
  await expect(passwordInput).toHaveAttribute('type', 'password');
  await passwordToggle.click();
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await expect(passwordToggle).toHaveAttribute('aria-pressed', 'true');

  // Fill basic fields, enter invalid text in age, and violate readonly cross-field quota rule.
  await page.getByLabel('用户名', { exact: true }).fill('guoxk');
  await page.getByLabel('邮箱', { exact: true }).fill('guoxk@example.com');
  await chooseOption(page, page.getByLabel('角色（数字 ID）', { exact: true }), '内容编辑');
  await page.getByLabel('年龄（数字）', { exact: true }).fill('abc');
  await page.getByLabel('配额上限', { exact: true }).fill('5');

  // Hide password fields via switch so password match rule is skipped and password fields are omitted.
  await page.getByLabel('设置登录密码', { exact: true }).click();
  await expect(passwordInput).toBeHidden();

  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('请输入有效数字')).toBeVisible();
  await expect(page.getByText('配额上限不能小于配额下限（10）')).toBeVisible();
  await expect(page.getByText('请先勾选同意协议')).toBeVisible();

  // Fix age to 0 (valid numeric zero), fix maxQuota, check agreement, and submit.
  await page.getByLabel('年龄（数字）', { exact: true }).fill('0');
  await page.getByLabel('配额上限', { exact: true }).fill('20');
  await page.getByLabel('服务协议', { exact: true }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();

  const payload = page.locator('[data-slot="form-submit-payload"]');
  await expect(payload).toBeVisible();
  const parsed = JSON.parse(await payload.innerText()) as Record<string, unknown>;
  expect(parsed.username).toBe('guoxk');
  expect(parsed.roleId).toBe(2);
  expect(parsed.age).toBe(0);
  expect(parsed.agreed).toBe(true);
  expect(parsed.teamIds).toEqual([10]);
  expect(parsed.tags).toEqual(['core']);
  expect('password' in parsed).toBe(false);
  expect('confirmPassword' in parsed).toBe(false);
});

test('cascading region->city async options clear on change and paginated remote search loads more', async ({
  page,
}) => {
  // Initial labels resolve via selectedLabels and resolveSelected without opening popups.
  const cityTrigger = page.getByLabel('所属城市（级联异步）', { exact: true });
  const projectTrigger = page.getByLabel('关联项目（分页远程搜索）', { exact: true });
  await expect(cityTrigger).toContainText('上海');
  await expect(projectTrigger).toContainText('Gvueter 专项项目 #12');

  // Changing region clears city and loads southern cities asynchronously.
  await chooseOption(page, page.getByLabel('所属大区', { exact: true }), '华南');
  await expect(cityTrigger).not.toContainText('上海');
  await chooseOption(page, cityTrigger, '深圳');
  await expect(cityTrigger).toContainText('深圳');

  // Paginated remote search: open -> page 1 -> Load more -> page 2 -> remote search #14.
  await projectTrigger.click();
  const popup = page.locator('[data-combobox-popup]');
  await expect(popup.getByRole('option', { name: 'Gvueter 专项项目 #01' })).toBeVisible();
  const loadMore = popup.locator('[data-slot="select-load-more"]');
  await expect(loadMore).toBeVisible();
  await loadMore.click();
  await expect(popup.getByRole('option', { name: 'Gvueter 专项项目 #06' })).toBeVisible();

  await popup.locator('[data-slot="combobox-input"]').fill('#14');
  const match = popup.getByRole('option', { name: 'Gvueter 专项项目 #14' });
  await expect(match).toBeVisible();
  await match.click();
  await expect(projectTrigger).toContainText('Gvueter 专项项目 #14');
});

test('FormDrawer and FormDialog support loading, dirty close guard, and saving', async ({
  page,
}) => {
  // Open FormDrawer in edit mode.
  await page.getByRole('button', { name: '抽屉编辑', exact: true }).click();
  const sheet = page.locator('[data-slot="sheet-content"][data-side="right"]');
  await expect(sheet).toBeVisible();
  const drawerUsername = sheet.getByLabel('用户名', { exact: true });
  await expect(drawerUsername).toHaveValue('lin.an');

  // Modify draft and cancel -> discard confirmation appears -> keep editing -> save.
  await drawerUsername.fill('lin.an.updated');
  await sheet.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: '继续编辑', exact: true }).click();
  await expect(drawerUsername).toHaveValue('lin.an.updated');

  await sheet.getByRole('button', { name: '保存', exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('[data-slot="form-submit-payload"]')).toContainText('lin.an.updated');

  // Open FormDialog in create mode and verify validation + save.
  await page.getByRole('button', { name: '弹窗新建', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByText('请输入用户名')).toBeVisible();
  await dialog.getByLabel('用户名', { exact: true }).fill('new.member');
  await dialog.getByLabel('邮箱', { exact: true }).fill('new.member@example.com');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-slot="form-submit-payload"]')).toContainText('new.member');
});
