import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory } from 'vue-router';
import { beforeEach, afterEach, expect, test, vi } from 'vite-plus/test';
import { createAppRouter } from './router';
import App from './App.vue';
import { apiClient } from './api/auth';
import { createSession, sessionKey } from './auth/session';
import { createQueryRuntime, queryRuntimeKey } from './query/runtime';
import { installSessionNavigation } from './router/session-navigation';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from './composables/use-display-preferences';
import { i18n, setAppLocale } from './locales';

const cleanups: Array<() => void> = [];
// AI modified: mount the real shell while keeping every API read inside the test.
beforeEach(() => {
  const requests: Record<string, unknown> = {
    '/auth/sessions': { records: [], total: 0 },
    '/users': { records: [], total: 0 },
    '/roles': { records: [], total: 0 },
    '/departments/tree': [],
    '/dicts/options/notice_type': [],
    '/notifications/unread-count': { unreadCount: 0 },
  };
  const unexpected: string[] = [];
  const interceptor = apiClient.interceptors.request.use((config) => {
    config.adapter = async () => {
      const path = config.url ?? '';
      if (!(path in requests)) unexpected.push(path);
      return { config, status: 200, statusText: 'OK', headers: {}, data: { data: requests[path] } };
    };
    return config;
  });
  cleanups.push(() => {
    apiClient.interceptors.request.eject(interceptor);
    expect(unexpected).toEqual([]);
  });
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  setAppLocale('zh-CN');
});
async function openApp(path = '/') {
  const router = createAppRouter(createMemoryHistory());
  const preferences = createDisplayPreferences({ getBrowserLanguages: () => ['zh-CN'] });
  cleanups.push(() => preferences.dispose());
  let account = {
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
  };
  let isLoggedIn = path !== '/login';
  const session = createSession({
    restore: async () => (isLoggedIn ? account : null),
    login: async () => {
      isLoggedIn = true;
      return account;
    },
    logout: async () => undefined,
  });
  installSessionNavigation(router, session);
  const runtime = createQueryRuntime({
    identity: session.identity,
    notify: () => undefined,
  });
  cleanups.push(() => runtime.dispose());
  cleanups.push(() => session.dispose());
  await router.push(path);
  await router.isReady();
  const wrapper = mount(App, {
    global: {
      plugins: [router, i18n, [VueQueryPlugin, { queryClient: runtime.client }]],
      provide: {
        [sessionKey as symbol]: session,
        [queryRuntimeKey as symbol]: runtime,
        [displayPreferencesKeySymbol as symbol]: preferences,
      },
      stubs: { Toaster: true },
    },
  });
  cleanups.push(() => wrapper.unmount());
  await flushPromises();
  async function revokePagePermissions() {
    account = { ...account, user: { ...account.user, isSuperAdmin: false, permissions: [] } };
    await session.restore(true);
  }
  return { wrapper, router, session, revokePagePermissions };
}
// AI modified: exercise URL-driven composition rather than duplicating navigation state in tests.
test('login has a standalone layout and returning home restores the existing shell', async () => {
  const { wrapper, router, session } = await openApp('/login');
  expect(wrapper.get('h1').text()).toBe('登录');
  expect(wrapper.find('aside').exists()).toBe(false);
  expect(wrapper.find('nav[aria-label="已打开的页面"]').exists()).toBe(false);
  expect(document.title).toBe('登录 · Gvueter Lite');
  await session.login({ username: 'demo-user', password: 'demo-only', remember: false });
  await router.replace('/');
  await flushPromises();
  expect(wrapper.get('h1').text()).toBe('首页');
  expect(wrapper.find('aside').exists()).toBe(true);
  expect(wrapper.get('nav[aria-label="已打开的页面"]').findAll('a')).toHaveLength(1);
  expect(document.title).toBe('首页 · Gvueter Lite');
});
test('direct links render placeholders and query changes reuse the existing tab', async () => {
  const { wrapper, router } = await openApp('/components/forms?mode=first');
  // AI modified: a single header title identifies the main content without a duplicate body heading.
  expect(wrapper.findAll('h1')).toHaveLength(1);
  expect(wrapper.get('header h1').text()).toBe('基础表单');
  expect(wrapper.get('main').attributes('aria-labelledby')).toBe('shell-page-title');
  expect(wrapper.get('nav[aria-label="面包屑"]').text()).toContain('组件中心');
  expect(wrapper.find('main table').exists()).toBe(false);
  expect(wrapper.text()).not.toContain('新增联系人');
  const pageContent = wrapper.get('.shell-page').element;
  await router.push('/components/forms?mode=second');
  await flushPromises();
  const tabs = wrapper.get('nav[aria-label="已打开的页面"]');
  expect(tabs.findAll('a')).toHaveLength(2);
  expect(tabs.get('[aria-current="page"]').attributes('href')).toBe(
    '/components/forms?mode=second',
  );
  expect(wrapper.get('.shell-page').element).toBe(pageContent);
});
test('closing current selects its left neighbor; closing another tab preserves the current URL', async () => {
  const { wrapper, router } = await openApp();
  await router.push('/components/forms');
  await router.push('/components/tables');
  await router.push('/system/users');
  await flushPromises();
  await wrapper.get('button[aria-label="关闭基础表单标签"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/system/users');
  await wrapper.get('button[aria-label="关闭用户管理标签"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/components/tables');
  expect(wrapper.get('h1').text()).toBe('基础表格');
  expect(wrapper.find('button[aria-label="关闭首页标签"]').exists()).toBe(false);
});
test('unknown routes keep the shell, create no error tab and can return home', async () => {
  const { wrapper, router } = await openApp('/unknown');
  expect(wrapper.get('h1').text()).toBe('页面不存在');
  expect(wrapper.find('aside').exists()).toBe(true);
  expect(wrapper.get('nav[aria-label="已打开的页面"]').findAll('a')).toHaveLength(1);
  await wrapper.get('main a').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/');
});

test('a background role downgrade removes the active page and its tab', async () => {
  const { wrapper, router, revokePagePermissions } = await openApp('/components/forms');
  expect(wrapper.get('nav[aria-label="已打开的页面"]').text()).toContain('基础表单');
  await revokePagePermissions();
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('forbidden'));
  await flushPromises();
  expect(wrapper.text()).toContain('没有权限访问此页面');
  expect(wrapper.get('nav[aria-label="已打开的页面"]').text()).not.toContain('基础表单');
});
