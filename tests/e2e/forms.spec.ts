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

test('extended forms page exercises radio-group, checkbox-group, slider, tags-input, time, datetime and tree-select', async ({
  page,
}) => {
  await page.goto('/components/extended-forms');
  await expect(page.getByRole('heading', { name: '扩展表单', exact: true }).first()).toBeVisible();

  // Select card radio option "蓝绿部署".
  await page.getByLabel('蓝绿部署', { exact: true }).click();
  // Select all notification channels.
  await page.getByRole('button', { name: '全选', exact: true }).click();
  // AI modified: exercise the tree's keyboard path from the trigger through selection.
  const deptTrigger = page.getByLabel('归属部门（TreeSelect 仅叶子）', { exact: true });
  await deptTrigger.press('ArrowDown');
  const treePopup = page.locator('[data-tree-select-popup]');
  const nodeSearch = treePopup.getByRole('combobox');
  await expect(nodeSearch).toBeFocused();
  await nodeSearch.fill('后端核心组');
  await expect(treePopup.getByRole('option', { name: '后端核心组', exact: true })).toBeVisible();
  await nodeSearch.press('ArrowDown');
  await nodeSearch.press('Enter');
  await expect(deptTrigger).toContainText('后端核心组');
  await expect(deptTrigger).toBeFocused();

  // AI modified: edit adjacent PIN slots and the same time segment with consecutive keystrokes.
  const pin = page.locator('[data-slot="pin-input-slot"]');
  await pin.first().focus();
  await page.keyboard.type('1234');
  await pin.nth(1).press('Backspace');
  await expect(pin.nth(2)).toHaveValue('3');
  await expect(pin.nth(3)).toHaveValue('4');
  await pin.nth(1).press('7');
  await pin.nth(4).press('5');
  await pin.nth(5).press('6');
  await expect(pin.nth(5)).toHaveValue('6');

  const hour = page.locator('[data-slot="field-time-wrap"]').getByRole('spinbutton').first();
  await hour.press('ArrowUp');
  await expect(hour).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(hour).toHaveText('11');

  await page.getByRole('button', { name: '保存', exact: true }).click();
  const payload = page.locator('[data-slot="form-submit-payload"]');
  await expect(payload).toBeVisible();
  const parsed = JSON.parse(await payload.innerText()) as Record<string, unknown>;
  expect(parsed.deployStrategy).toBe('blue-green');
  expect(parsed.notifyChannels).toEqual(['inbox', 'email', 'webhook']);
  expect(parsed.departmentId).toBe(112);
  expect(parsed.verifyCode).toBe('173456');
  expect(parsed.dailySyncTime).toBe('11:30');

  await page.setViewportSize({ width: 390, height: 844 });
  await deptTrigger.click();
  const mobileOption = treePopup.getByRole('option', { name: '后端核心组', exact: true });
  await expect(mobileOption).toBeVisible();
  expect((await mobileOption.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await mobileOption.click();
  await expect(treePopup).toBeHidden();
});

test('complex forms page exercises upload, field-array add/validate/reorder, and Tiptap richtext', async ({
  page,
}) => {
  await page.goto('/components/complex-forms');
  await expect(page.getByRole('heading', { name: '复杂表单', exact: true }).first()).toBeVisible();

  // AI modified: exercise the shared upload button and the numeric draft guard in the browser.
  const fileChooser = page.waitForEvent('filechooser');
  await page.locator('[data-slot="file-upload-dropzone"]').click();
  await (
    await fileChooser
  ).setFiles({ name: 'scope.txt', mimeType: 'text/plain', buffer: Buffer.from('scope') });
  await expect(page.locator('[data-slot="upload-file-item"]').getByText('scope.txt')).toBeVisible();

  const quota = page.getByLabel('人天预算', { exact: true }).first();
  await quota.fill('30.');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('请输入有效数字', { exact: true })).toBeVisible();
  await expect(quota).toBeFocused();
  await expect(page.locator('[data-slot="form-submit-payload"]')).toBeHidden();
  await quota.fill('31');

  // Add a second member row and confirm per-row validation blocks empty submit.
  await page.getByRole('button', { name: '新增成员', exact: true }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('请输入成员姓名', { exact: true })).toBeVisible();

  // Fill second member name and submit.
  const nameInputs = page.locator('input[id$="-name"]');
  await expect(nameInputs.nth(1)).toBeFocused();
  await nameInputs.nth(1).fill('陈晨');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  const payload = page.locator('[data-slot="form-submit-payload"]');
  await expect(payload).toBeVisible();
  const parsed = JSON.parse(await payload.innerText()) as {
    attachments: { name: string }[];
    contacts: { name: string; quota: number }[];
    content: string;
  };
  expect(parsed.contacts.map((c) => c.name)).toEqual(['林安', '陈晨']);
  expect(parsed.contacts[0]?.quota).toBe(31);
  expect(parsed.attachments.map((file) => file.name)).toEqual(['architecture-v2.pdf', 'scope.txt']);
  expect(parsed.content).toContain('SchemaForm');
});

test('booking wizard validates each step and preserves the selected path and seconds on return', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/components/complex-forms');
  const wizard = page.locator('[data-slot="booking-wizard"]');
  const next = wizard.getByRole('button', { name: '下一步' });
  await next.click();
  await expect(wizard.getByRole('alert')).toHaveText('请完整填写本项。');
  await wizard.getByLabel('会议主题').fill('周例会');
  await next.click();
  await next.click();
  await expect(wizard.getByRole('alert').first()).toBeVisible();
  const site = wizard.getByRole('combobox').first();
  await site.press('Enter');
  const east = page.getByRole('option', { name: '东区' });
  await expect(east).toBeVisible();
  await expect.poll(async () => (await east.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await east.press('Enter');
  const room = wizard.getByRole('combobox').nth(1);
  await room.click();
  await page.getByRole('option', { name: '培训室' }).click();
  await site.click();
  await page.getByRole('option', { name: '西区' }).click();
  await expect(room).not.toContainText('培训室');
  await room.click();
  await page.getByRole('option', { name: '会议室' }).click();
  for (const name of ['开始日期与时间', '结束日期与时间']) {
    await wizard.getByRole('button', { name: '会议时段 · ' + name }).click();
    await page
      .getByRole('dialog', { name: '会议时段 · ' + name, exact: true })
      .getByRole('button', { name: '此刻' })
      .click();
  }
  await next.click();
  await expect(wizard.getByText('西区 / 会议室')).toBeVisible();
  await expect(wizard.locator('dd').last()).toHaveText(/\d{2}:\d{2}:\d{2} — .*\d{2}:\d{2}:\d{2}/);
  await wizard.getByRole('button', { name: '上一步' }).click();
  await expect(room).toContainText('会议室');
  await wizard.getByRole('button', { name: '上一步' }).click();
  await expect(wizard.getByLabel('会议主题')).toHaveValue('周例会');
  await next.click();
  await next.click();
  await wizard.getByRole('button', { name: '确认预约' }).click();
  await expect(wizard.getByRole('status')).toContainText('周例会');
  await expect(wizard.getByRole('button', { name: '确认预约' })).toHaveCount(0);
});
