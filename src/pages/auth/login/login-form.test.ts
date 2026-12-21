import { mount } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import LoginForm from './LoginForm.vue';
import { ApiError } from '../../../http';
import type { SessionGateway } from '../../../api/auth/contracts';
import { createSession, sessionKey } from '../../../auth/session';

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function openForm(
  enterAccount = vi.fn<() => Promise<void>>(),
  login?: SessionGateway['login'],
) {
  vi.useFakeTimers();
  const session = createSession({
    restore: async () => null,
    login:
      login ??
      (() =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                authContext: 'test-session',
                expiresAt: Date.now() + 60_000,
                mustChangePassword: false,
                user: {
                  id: 'demo-user',
                  username: 'demo-user',
                  displayName: '示例用户',
                  email: null,
                  roleId: 'role-super-admin',
                  roleCode: 'super_admin',
                  roleName: '预览账号',
                  isSuperAdmin: true,
                  permissions: [],
                },
              }),
            700,
          ),
        )),
    logout: async () => undefined,
  });
  await session.restore();
  const wrapper = mount(LoginForm, {
    props: { enterAccount },
    global: { provide: { [sessionKey as symbol]: session } },
  });
  cleanups.push(() => wrapper.unmount());
  cleanups.push(() => session.dispose());
  return { wrapper, enterAccount };
}

// AI modified: cover the demo boundary and cancellation, not CSS or implementation details.
test('empty or whitespace usernames cannot enter the preview', async () => {
  const { wrapper, enterAccount } = await openForm();
  await wrapper.get('form').trigger('submit');
  expect(wrapper.findAll('[role="alert"]')).toHaveLength(2);
  await wrapper.get('#login-username').setValue('   ');
  await wrapper.get('#login-password').setValue('demo-only');
  await wrapper.get('form').trigger('submit');
  await vi.advanceTimersByTimeAsync(1000);
  expect(wrapper.get('#login-username').attributes('aria-invalid')).toBe('true');
  expect(wrapper.get('#login-password').attributes('aria-invalid')).toBe('false');
  expect(enterAccount).not.toHaveBeenCalled();
});

test('login stays busy with the original password until navigation finishes and can retry a failed navigation', async () => {
  let failNavigation!: (error: Error) => void;
  const navigation = new Promise<void>((_, reject) => {
    failNavigation = reject;
  });
  const { wrapper, enterAccount } = await openForm(
    vi.fn<() => Promise<void>>().mockReturnValueOnce(navigation).mockResolvedValue(undefined),
  );
  await wrapper.get('#login-username').setValue('demo-user');
  await wrapper.get('#login-password').setValue(' demo-only ');
  await wrapper.get('button[aria-label="显示密码"]').trigger('click');
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe(' demo-only ');
  expect(wrapper.get('#login-password').attributes('type')).toBe('text');
  await wrapper.get('button[aria-label="隐藏密码"]').trigger('click');
  await wrapper.get('form').trigger('submit');
  await wrapper.get('form').trigger('submit');
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
  expect(wrapper.get('[role="status"]').text()).toBe('正在验证账号，请稍候…');
  expect(enterAccount).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(700);
  expect(enterAccount).toHaveBeenCalledTimes(1);
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe(' demo-only ');
  expect(wrapper.findAll('[role="alert"]')).toHaveLength(0);
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
  await wrapper.get('form').trigger('submit');
  expect(enterAccount).toHaveBeenCalledTimes(1);
  failNavigation(new Error('导航中断'));
  await vi.advanceTimersByTimeAsync(0);
  expect(wrapper.get('[role="status"]').text()).toBe('导航中断');
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined();
  await wrapper.get('form').trigger('submit');
  expect(enterAccount).toHaveBeenCalledTimes(2);
});

test('leaving the form cancels pending demo navigation', async () => {
  const { wrapper, enterAccount } = await openForm();
  await wrapper.get('#login-username').setValue('demo-user');
  await wrapper.get('#login-password').setValue('demo-only');
  await wrapper.get('form').trigger('submit');
  wrapper.unmount();
  await vi.advanceTimersByTimeAsync(1000);
  expect(enterAccount).not.toHaveBeenCalled();
});

// AI modified: cover both login modes even when CI sets a workspace-wide API mode.
test('real API login hides demo accounts', async () => {
  vi.stubEnv('VITE_API_MODE', 'real');
  const { wrapper } = await openForm();
  expect(wrapper.find('#demo-accounts-label').exists()).toBe(false);
});

test('choosing a demo role clears validation and waits for explicit submission', async () => {
  vi.stubEnv('VITE_API_MODE', 'mock');
  const { wrapper, enterAccount } = await openForm();
  await wrapper.get('form').trigger('submit');
  const specialist = wrapper.findAll('button').find((button) => button.text().includes('业务专员'));
  expect(specialist).toBeDefined();
  await specialist!.trigger('click');
  expect(wrapper.get<HTMLInputElement>('#login-username').element.value).toBe('lin.wei');
  expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe('demo-only');
  expect(wrapper.findAll('[role="alert"]')).toHaveLength(0);
  expect(enterAccount).not.toHaveBeenCalled();
});

// AI modified: incomplete codes stay local and a code must never follow an account switch.
test('authenticator challenge preserves leading zeros and resets on account change', async () => {
  const login = vi
    .fn<SessionGateway['login']>()
    .mockRejectedValueOnce(
      new ApiError({ kind: 'http', status: 401, code: 'TOTP_REQUIRED', message: 'OTP' }),
    )
    .mockRejectedValueOnce(
      new ApiError({ kind: 'http', status: 400, code: 'INVALID_TOTP', message: 'Rejected' }),
    );
  const { wrapper, enterAccount } = await openForm(undefined, login);
  await wrapper.get('#login-username').setValue('user');
  await wrapper.get('#login-password').setValue('secret');
  const submit = async () => {
    await wrapper.get('form').trigger('submit');
    await vi.advanceTimersByTimeAsync(0);
  };
  await submit();
  const otp = wrapper.get<HTMLInputElement>('#login-otp');
  await otp.setValue('123');
  await submit();
  expect(login).toHaveBeenCalledTimes(1);
  await otp.setValue('001234');
  await submit();
  expect(login.mock.calls[1]?.[0]).toMatchObject({ username: 'user', otpCode: '001234' });
  expect(otp.element.value).toBe('');
  expect(wrapper.get('[role="status"]').text()).toContain('验证码错误');
  await otp.setValue('654321');
  await wrapper.get('#login-username').setValue('another');
  expect(wrapper.find('#login-otp').exists()).toBe(false);
  expect(enterAccount).not.toHaveBeenCalled();
});
