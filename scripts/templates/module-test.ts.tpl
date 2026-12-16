import { expect, test } from '@playwright/test';

// AI modified: exercise both translations even when the initialized project pins a locale.
for (const language of [
  { locale: 'zh-CN', title: __TITLE__, username: '用户名', password: '密码', login: '登录', create: '新增', edit: '编辑', save: '保存' },
  { locale: 'en-US', title: __TITLE_EN__, username: 'Username', password: 'Password', login: 'Sign in', create: 'Create', edit: 'Edit', save: 'Save' },
]) {
  test('__NAME__ list and editor in ' + language.locale, async ({ page }) => {
    await page.addInitScript(locale => localStorage.setItem('gvueter.display-preferences.v1', JSON.stringify({locale})), language.locale);
    await page.goto('/login');
    await page.getByLabel(language.username, {exact:true}).fill('admin');
    await page.getByLabel(language.password, {exact:true}).fill('123456');
    await page.getByRole('button',{name:language.login,exact:true}).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/__GROUP__/__NAME__');
    const list = page.getByRole('region',{name:language.title,exact:true});
    const editor = page.getByRole('dialog',{name:language.title});
    await expect(list).toBeVisible();
    __CHECK_MOCK__
    await list.getByRole('button',{name:language.create,exact:true}).click();
    await expect(editor).toBeVisible();
  });
}
