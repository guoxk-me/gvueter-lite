import { mount } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import LoginForm from './LoginForm.vue';
import { createSession, sessionKey } from '../../../auth/session';

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.useRealTimers();
});

async function openForm() {
  vi.useFakeTimers();
  const session = createSession({
    restore: async () => null,
    login: () =>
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
      ),
    logout: async () => undefined,
  });
  await session.restore();
  const wrapper = mount(LoginForm, { global: { provide: { [sessionKey as symbol]: session } } });
  cleanups.push(() => wrapper.unmount());
  cleanups.push(() => session.dispose());
  return wrapper;
}

// AI modified: cover the demo boundary and cancellation, not CSS or implementation details.
test('empty or whitespace usernames cannot enter the preview', async () => {
  const wrapper = await openForm();
  await wrapper.get('form').trigger('submit');
  expect(wrapper.findAll('[role="alert"]')).toHaveLength(2);
  await wrapper.get('#login-username').setValue('   ');
  await wrapper.get('#login-password').setValue('demo-only');
  await wrapper.get('form').trigger('submit');
  await vi.advanceTimersByTimeAsync(1000);
  expect(wrapper.get('#login-username').attributes('aria-invalid')).toBe('true');
  expect(wrapper.get('#login-password').attributes('aria-invalid')).toBe('false');
  expect(wrapper.emitted('authenticated')).toBeUndefined();
});

test('valid demo input shows progress and emits only one credential-free navigation event', async () => {
  const wrapper = await openForm();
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
  expect(wrapper.emitted('authenticated')).toBeUndefined();
  await vi.advanceTimersByTimeAsync(700);
  expect(wrapper.emitted('authenticated')).toEqual([[]]);
});

test('leaving the form cancels pending demo navigation', async () => {
  const wrapper = await openForm();
  await wrapper.get('#login-username').setValue('demo-user');
  await wrapper.get('#login-password').setValue('demo-only');
  await wrapper.get('form').trigger('submit');
  wrapper.unmount();
  await vi.advanceTimersByTimeAsync(1000);
  expect(wrapper.emitted('authenticated')).toBeUndefined();
});
