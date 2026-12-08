import { test, expect } from '@playwright/test';

test('the detail example supports keyboard copy, history and printing', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/detail');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  await expect(page.getByRole('heading', { name: '采购单详情' })).toBeVisible();
  await page.getByRole('button', { name: '复制采购单号' }).press('Enter');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('PO-2026-0418');
  await page.getByRole('button', { name: '审批记录' }).click();
  await expect(page.getByText('已提交申请', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '审批记录' }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByText('已提交申请', { exact: false })).toBeVisible();
  await expect(page.getByText('PO-2026-0418', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#app-sidebar')).toBeHidden();
  await expect(page.locator('#shell-page-title')).toBeHidden();
  await expect(tabs).toBeHidden();
  await expect(page.locator('.purchase-order button:visible')).toHaveCount(0);
});

test('record tabs restore distinct users, support reordering, and close independently', async ({
  page,
}) => {
  await page.goto('/system/users/admin');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/system\/users\/admin$/);
  const tabs = page.getByRole('navigation', { name: '已打开的页面' });
  const admin = tabs.locator('a[href="/system/users/admin"]');
  await expect(admin).toContainText('admin');
  await page.locator('header a[href="/system/users"]').click();
  const second = page
    .locator('tbody a[href^="/system/users/"]:not([href="/system/users/admin"])')
    .first();
  const path = await second.getAttribute('href');
  await second.click();
  const other = tabs.locator('a[href="' + path + '"]');
  await expect(other).toBeVisible();
  await expect(admin).toBeVisible();
  await other.locator('..').dragTo(admin.locator('..'));
  const linkPaths = () =>
    tabs.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  await expect
    .poll(
      async () =>
        (await linkPaths()).indexOf(path) < (await linkPaths()).indexOf('/system/users/admin'),
    )
    .toBe(true);
  await page.reload();
  await expect(other).toBeVisible();
  expect((await linkPaths()).indexOf(path)).toBeLessThan(
    (await linkPaths()).indexOf('/system/users/admin'),
  );
  await other.click({ button: 'middle' });
  await expect(other).toHaveCount(0);
  await admin.click();
  await expect(page.locator('header h1')).toContainText('admin');
});

test('missing user detail keeps its parent selected and links back to the user list', async ({
  page,
}) => {
  await page.goto('/system/users/85c81634-2533-46fa-bedc-48fbe783b700');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const feedback = page.getByRole('alert').filter({ hasText: '用户不存在或已被删除' });
  await expect(feedback).toBeVisible();
  const parent = page.locator('#app-sidebar a[href="/system/users"]');
  await expect(parent).toHaveAttribute('aria-current', 'location');
  await feedback.getByRole('link', { name: '返回用户列表' }).click();
  await expect(page).toHaveURL(/\/system\/users$/);
  await expect(parent).toHaveAttribute('aria-current', 'page');
});
