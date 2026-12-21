import { createHmac, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, password: string) {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('smoke-admin');
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

// AI modified: use the test authenticator's RFC vector to exercise a real enrolled session.
function authenticatorCode(counter: number) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', '12345678901234567890').update(message).digest();
  return ((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

test('first login, RBAC, authenticator challenge and account recovery', async ({ page }) => {
  const temporaryPassword = process.env.FULLSTACK_TEMP_PASSWORD!;
  const password = 'Smoke-8' + randomUUID();
  await login(page, temporaryPassword);
  await page.getByLabel('当前密码', { exact: true }).fill(temporaryPassword);
  await page.getByLabel('新密码', { exact: true }).fill(password);
  await page.getByLabel('确认新密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '确认修改' }).click();
  await expect(page.locator('header h1')).toHaveText('首页');
  await page.goto('/system/users');
  await expect(page.getByRole('row').filter({ hasText: 'smoke-admin' })).toBeVisible();
  await page.goto('/system/roles');
  await expect(page.getByRole('heading', { name: '角色管理' })).toBeVisible();

  // Lite handles sign-in for accounts enrolled by the full client.
  const session = await page.request.get('/api/auth/session');
  const {
    data: { authContext },
  } = await session.json();
  // AI modified: an approved draft must leave the user store unchanged.
  if (process.env.FULLSTACK_AI === '1') {
    const headers = { 'X-Auth-Context': authContext };
    const role = await page.request.post('/api/roles', {
      headers,
      data: {
        code: 'ai_operator',
        name: '测试专员',
        description: 'fixture-private-address@example.com',
        permissions: [],
      },
    });
    expect(role.ok()).toBe(true);
    await page.locator('#app-sidebar').getByRole('button', { name: 'AI 助手' }).click();
    await page
      .getByPlaceholder('描述任务，Enter 发送')
      .fill('参考测试专员角色，为新成员起草账号 new.user');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await expect(page.getByText('新成员 (new.user) · 测试专员')).toBeVisible();
    await page.getByRole('button', { name: '确认草稿' }).click();
    await expect(page.getByText('草稿已就绪，请在表单中手动保存。')).toBeVisible();
    await page.getByRole('button', { name: '打开新增表单' }).click();
    await expect(page.getByRole('dialog', { name: '新增用户' }).getByLabel('用户名')).toHaveValue(
      'new.user',
    );
    const users = await page.request.get('/api/users?keyword=new.user', { headers });
    expect((await users.json()).data.total).toBe(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '新增用户' })).toBeHidden();
  } else await expect(page.getByRole('button', { name: 'AI 助手' })).toHaveCount(0);
  const counter = Math.floor(Date.now() / 30_000);
  const bound = await page.request.post('/api/auth/authenticator', {
    headers: { 'X-Auth-Context': authContext },
    data: {
      password,
      action: 'enable',
      secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      otpCode: authenticatorCode(counter),
    },
  });
  expect(bound.status()).toBe(200);
  const {
    data: { recoveryCode },
  } = await bound.json();
  await page.context().clearCookies();
  await login(page, password);
  const otp = page.getByLabel('认证器验证码', { exact: true });
  await expect(otp).toBeFocused();
  await otp.fill(authenticatorCode(counter));
  await otp.press('Enter');
  await expect(page.getByText('验证码错误或已使用，请输入新的验证码。')).toBeVisible();
  await expect(otp).toHaveValue('');
  await otp.fill(authenticatorCode(counter + 1));
  await otp.press('Enter');
  await expect(page.locator('header h1')).toHaveText('首页');

  await page.context().clearCookies();
  await login(page, password);
  await expect(otp).toBeVisible();
  await page.getByRole('button', { name: '忘记密码？' }).click();
  await page.getByRole('button', { name: '使用一次性恢复码' }).click();
  const reset = page.getByRole('dialog', { name: '找回密码' });
  const newPassword = 'Reset-8' + randomUUID();
  await expect(reset.getByLabel('用户名', { exact: true })).toHaveValue('smoke-admin');
  const recovery = reset.getByLabel('一次性恢复码', { exact: true });
  const confirmation = reset.getByLabel('确认新密码', { exact: true });
  const submit = reset.getByRole('button', { name: '确认', exact: true });
  await recovery.fill('invalid');
  await reset.getByLabel('新密码', { exact: true }).fill(newPassword);
  await confirmation.fill(password);
  await submit.click();
  await expect(reset.getByRole('alert')).toHaveText('两次输入的新密码不一致。');
  await confirmation.fill(newPassword);
  await submit.click();
  await expect(reset.getByRole('alert')).toHaveText('账号或恢复码无效');
  await recovery.fill(recoveryCode);
  await submit.click();
  await expect(reset).toBeHidden();
  await expect(otp).toBeHidden();
  await expect(page.locator('#login-password')).toHaveValue('');
  await page.locator('#login-password').fill(newPassword);
  await page.locator('#login-password').press('Enter');
  await expect(page.locator('header h1')).toHaveText('首页');
});
