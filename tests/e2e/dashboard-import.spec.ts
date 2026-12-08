import { test, expect, type Page } from '@playwright/test';
import writeWorkbook from 'write-excel-file/node';
async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('用户名').fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}
test('dashboard range and chart examples render in both themes', async ({ page }) => {
  await signIn(page);
  await expect(page.locator('[data-chart="activity"] svg').first()).toBeVisible();
  const range = page.getByRole('combobox', { name: '统计周期' });
  await range.click();
  await page.getByRole('option', { name: /30/ }).click();
  await expect(range).toContainText('30');
  await page.locator('#app-sidebar a[href="/components/charts"]').click();
  await expect(page.locator('figure svg').first()).toBeVisible();
  await expect(page.locator('figure')).toHaveCount(4);
  const stacked = page.getByRole('switch', { name: '堆叠显示' });
  await stacked.click();
  await expect(stacked).toBeChecked();
  await expect(page.locator('svg g[class*="stacked-bar-component"] path').first()).toBeAttached();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('combobox', { name: '统计周期' }).focus();
  await page.keyboard.press('Enter');
  const option = page.getByRole('option', { name: /30/ });
  await expect(option).toBeVisible();
  expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('option', { name: /7/ })).toBeFocused();
  await page.keyboard.press('End');
  await expect(option).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox', { name: '统计周期' })).toContainText('30');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
});
for (const ext of ['csv', 'xlsx'] as const) {
  test('preview, report and submit ' + ext + ' projects', async ({ page }) => {
    await signIn(page);
    await page.goto('/components/tables');
    await page.getByRole('button', { name: '批量导入' }).click();
    const dialog = page.getByRole('dialog');
    const headers = ['项目编号', '项目名称', '负责人', '部门'];
    const rows = [headers, ['NEW-01', '新项目', '林安', '产品'], ['NEW-02', '', '林安', '技术']];
    const file =
      ext === 'csv'
        ? Buffer.from(rows.map((row) => row.join(',')).join('\n'))
        : Buffer.from(await writeWorkbook(rows).toBuffer());
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: '下载模板' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'projects.' + ext,
      mimeType:
        ext === 'csv'
          ? 'text/csv'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: file,
    });
    await expect(dialog.getByText(/有效 1 行/)).toBeVisible();
    await dialog.getByRole('combobox', { name: '预览筛选' }).click();
    await page.getByRole('option', { name: '仅看异常行' }).click();
    await expect(dialog.getByText('NEW-01', { exact: true })).toHaveCount(0);
    const report = page.waitForEvent('download');
    await dialog.getByRole('button', { name: '导出错误报告' }).click();
    await report;
    await dialog.getByRole('button', { name: '提交有效行' }).click();
    await expect(dialog.getByRole('status')).toContainText('已创建 1 行');
    await dialog.getByRole('button', { name: '关闭', exact: true }).first().click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('NEW-01', { exact: true })).toBeVisible();
  });
}

for (const entity of ['users', 'dicts'] as const) {
  test(
    'batch import refreshes the ' + entity + ' list and reports server validation',
    async ({ page }) => {
      await signIn(page);
      await page.goto('/system/' + entity);
      await page.getByRole('button', { name: '批量导入' }).click();
      const dialog = page.getByRole('dialog');
      const csv =
        entity === 'users'
          ? 'username,displayName,roleCode\nqa.import,QA Import,viewer\nadmin,Existing,viewer'
          : 'value,label\nimported,QA Import\nimported,Duplicate';
      await dialog
        .locator('input[type=file]')
        .setInputFiles({ name: 'import.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
      await dialog.getByRole('button', { name: '提交有效行' }).click();
      await expect(dialog.getByRole('status')).toContainText('已创建 1 行');
      let issuedPassword: string | undefined;
      if (entity === 'users') {
        await expect(dialog.getByRole('status')).toContainText('提交失败 1 行');
        const credential = dialog.getByRole('listitem').filter({ hasText: 'qa.import' });
        issuedPassword = (await credential.innerText()).split(' · ')[1]?.trim();
        expect(issuedPassword).toBeTruthy();
      }
      await dialog.getByRole('button', { name: '关闭', exact: true }).first().click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText('QA Import', { exact: true })).toBeVisible();
      if (issuedPassword) {
        // AI modified: prove imported credentials can sign in and that a reset replaces them.
        const login = (username: string, password: string) =>
          page.evaluate(
            async (credentials) => {
              const response = await fetch('/_mock/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...credentials, remember: false }),
              });
              const body = await response.json();
              return { status: response.status, mustChangePassword: body.data?.mustChangePassword };
            },
            { username, password },
          );
        expect(await login('qa.import', issuedPassword)).toEqual({
          status: 200,
          mustChangePassword: true,
        });
        expect((await login('admin', '123456')).status).toBe(200);
        await page.reload();
        const user = page.getByRole('row').filter({ hasText: 'qa.import' });
        await user.getByRole('button', { name: /重置密码/ }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: '重置密码' }).click();
        const resetPassword = await page
          .getByRole('dialog', { name: /临时密码/ })
          .locator('code')
          .innerText();
        expect((await login('qa.import', issuedPassword)).status).toBe(401);
        expect(await login('qa.import', resetPassword)).toEqual({
          status: 200,
          mustChangePassword: true,
        });
        await page.clock.setFixedTime(new Date(Date.now() + 25 * 3600000));
        expect((await login('qa.import', resetPassword)).status).toBe(401);
      }
    },
  );
}
