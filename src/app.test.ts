import { computed, effectScope } from 'vue';
import brand from './config/brand-defaults.json';
import { sha256 } from 'js-sha256';
import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createMemoryHistory } from 'vue-router';
import { beforeEach, afterEach, expect, test, vi } from 'vite-plus/test';
import { routes } from './router/routes';
import { pageRoutes, type ShellPage } from './router/page-meta';
import { createAppRouter } from './router';
import App from './App.vue';
import { apiClient } from './api/client';
import * as notifications from './api/notifications';
import { createSession, sessionKey } from './auth/session';
import { createQueryRuntime, queryRuntimeKey } from './query/runtime';
import { useScreenLock, screenLockKey } from './layouts/use-screen-lock';
import { installSessionNavigation } from './router/session-navigation';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from './composables/use-display-preferences';
import { i18n, setAppLocale } from './locales';

const cleanups: Array<() => void> = [];
// AI modified: mount the real shell while keeping every API read inside the test.
beforeEach(() => {
  sessionStorage.clear();
  const requests: Record<string, unknown> = {
    '/dashboard/overview': {
      scope: 'global',
      activityTrend: [],
      roleDistribution: [],
      deviceDistribution: [],
      actionBreakdown: [],
    },
    '/sessions': { records: [], total: 0 },
    '/auth/sessions': { records: [], total: 0 },
    '/users': { records: [], total: 0 },
    '/roles/permissions': [],
    '/roles': { records: [], total: 0 },
    '/departments/tree': [],
    '/dicts/options/notice_type': [],
    '/notifications': { records: [], total: 0, unreadCount: 0 },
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
  const scope = effectScope();
  cleanups.push(() => scope.stop());
  const screenLock = scope.run(() =>
    useScreenLock(
      computed(() => session.account.value?.authContext),
      session.status,
    ),
  )!;
  installSessionNavigation(router, session, screenLock.locked);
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
        [screenLockKey as symbol]: screenLock,
        [sessionKey as symbol]: session,
        [queryRuntimeKey as symbol]: runtime,
        [displayPreferencesKeySymbol as symbol]: preferences,
      },
      stubs: { Toaster: true },
    },
  });
  cleanups.push(() => wrapper.unmount());
  await vi.dynamicImportSettled();
  await flushPromises();
  async function revokePagePermissions() {
    account = { ...account, user: { ...account.user, isSuperAdmin: false, permissions: [] } };
    await session.restore(true);
  }
  return { wrapper, router, session, runtime, revokePagePermissions };
}
test('the visible dashboard refreshes unread notices on fallback polls even when their count stays level', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  const notice = {
    id: 'notice-1',
    announcementId: null,
    category: 'announcement',
    title: '第一条公告',
    content: '',
    linkUrl: null,
    senderName: 'admin',
    isRead: false,
    readAt: null,
    createdAt: '2026-12-01T09:00:00Z',
  };
  const unreadCount = vi.spyOn(notifications, 'getUnreadNotificationCount').mockResolvedValue(0);
  const list = vi.spyOn(notifications, 'listMyNotifications').mockResolvedValue({
    records: [],
    total: 0,
    unreadCount: 0,
  });
  try {
    const { wrapper } = await openApp();
    await vi.waitFor(() => expect(wrapper.text()).toContain('所有通知均已读'));
    unreadCount.mockResolvedValue(1);
    list.mockResolvedValue({ records: [notice], total: 1, unreadCount: 1 });
    await vi.advanceTimersByTimeAsync(60_000);
    await vi.waitFor(() => expect(wrapper.get('main').text()).toContain('第一条公告'));

    const replacement = { ...notice, id: 'notice-2', title: '第二条公告' };
    list.mockResolvedValue({ records: [replacement], total: 1, unreadCount: 1 });
    await vi.advanceTimersByTimeAsync(60_000);
    await vi.waitFor(() => expect(wrapper.get('main').text()).toContain('第二条公告'));
    expect(wrapper.get('main').text()).not.toContain('第一条公告');
  } finally {
    list.mockRestore();
    unreadCount.mockRestore();
    vi.useRealTimers();
  }
});

// AI modified: exercise URL-driven composition rather than duplicating navigation state in tests.
test('login has a standalone layout and returning home restores the existing shell', async () => {
  const { wrapper, router, session } = await openApp('/login');
  expect(wrapper.get('h1').text()).toBe('登录');
  expect(wrapper.find('aside').exists()).toBe(false);
  expect(wrapper.find('nav[aria-label="已打开的页面"]').exists()).toBe(false);
  expect(document.title).toBe(`登录 · ${brand.name} ${brand.edition}`);
  await session.login({ username: 'demo-user', password: 'demo-only', remember: false });
  await router.replace('/');
  await vi.dynamicImportSettled();
  await flushPromises();
  expect(wrapper.get('h1').text()).toBe('首页');
  expect(wrapper.find('aside').exists()).toBe(true);
  expect(wrapper.get('nav[aria-label="已打开的页面"]').findAll('a')).toHaveLength(1);
  expect(document.title).toBe(`首页 · ${brand.name} ${brand.edition}`);
});
test('direct links render the page and equivalent addresses reuse its tab and instance', async () => {
  const { wrapper, router } = await openApp('/system/sessions?mode=first');
  // AI modified: a single header title identifies the main content without a duplicate body heading.
  expect(wrapper.findAll('h1')).toHaveLength(1);
  expect(wrapper.get('header h1').text()).toBe('在线会话');
  expect(wrapper.get('main').attributes('aria-labelledby')).toBe('shell-page-title');
  expect(wrapper.get('nav[aria-label="面包屑"]').text()).toContain('运维监控');
  expect(wrapper.text()).not.toContain('新增联系人');
  const pageContent = wrapper.get('.shell-page').element;
  await router.push('/system/sessions?mode=second');
  await flushPromises();
  const tabs = wrapper.get('nav[aria-label="已打开的页面"]');
  expect(tabs.findAll('a')).toHaveLength(2);
  expect(tabs.get('[aria-current="page"]').attributes('href')).toBe('/system/sessions?mode=second');
  expect(wrapper.get('.shell-page').element).toBe(pageContent);
  await router.push('/system/sessions/?mode=second');
  await flushPromises();
  expect(tabs.findAll('a')).toHaveLength(2);
  expect(wrapper.get('.shell-page').element).toBe(pageContent);
});
test('closing current selects its left neighbor; closing another tab preserves the current URL', async () => {
  const { wrapper, router } = await openApp();
  await router.push('/system/sessions');
  await router.push('/system/roles');
  await router.push('/system/users');
  await flushPromises();
  await wrapper.get('button[aria-label="关闭在线会话标签"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/system/users');
  await wrapper.get('button[aria-label="关闭用户管理标签"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/system/roles');
  expect(wrapper.get('h1').text()).toBe('角色管理');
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
  const { wrapper, router, revokePagePermissions } = await openApp('/system/sessions');
  expect(wrapper.get('nav[aria-label="已打开的页面"]').text()).toContain('在线会话');
  await revokePagePermissions();
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('forbidden'));
  await flushPromises();
  expect(wrapper.text()).toContain('没有权限访问此页面');
  expect(wrapper.get('nav[aria-label="已打开的页面"]').text()).not.toContain('在线会话');
});

// AI modified: exercise storage and query lifetime through the same router and account as the production shell.
test('restored tab addresses are deduplicated and invalid routes are discarded', async () => {
  sessionStorage.setItem(
    `gvueter.tabs.v1:${sha256('demo-user')}`,
    JSON.stringify({
      owner: sha256('demo-user'),
      paths: [
        null,
        '//outside.invalid',
        '/missing',
        '/login',
        '/system/sessions?q=first',
        '/system/sessions?q=second',
      ],
    }),
  );
  const { wrapper } = await openApp();
  const links = wrapper.get('nav[aria-label="已打开的页面"]').findAll('a');
  expect(links.map((link) => link.attributes('href'))).toEqual(['/', '/system/sessions?q=first']);
});

test.each([
  'invalid json',
  JSON.stringify({ owner: sha256('someone-else'), paths: ['/system/sessions'] }),
])('damaged or foreign storage falls back to the current route', async (saved) => {
  sessionStorage.setItem(`gvueter.tabs.v1:${sha256('demo-user')}`, saved);
  const { wrapper } = await openApp('/system/roles');
  expect(
    wrapper
      .get('nav[aria-label="已打开的页面"]')
      .findAll('a')
      .map((link) => link.attributes('href')),
  ).toEqual(['/', '/system/roles']);
});

test('a full workspace refuses a new page and accepts it after an existing tab closes', async () => {
  const extraPages: ShellPage[] = Array.from({ length: 21 }, (_, index) => ({
    name: 'capacity-test-' + index,
    path: '/capacity-test-' + index,
    meta: { titleKey: 'nav.pages.sessions', icon: 'sessions' },
  }));
  const routeCount = routes.length;
  const pageCount = pageRoutes.length;
  pageRoutes.push(...extraPages);
  routes.push(...extraPages.map((page) => ({ ...page, component: { render: () => null } })));
  try {
    sessionStorage.setItem(
      `gvueter.tabs.v1:${sha256('demo-user')}`,
      JSON.stringify({
        owner: sha256('demo-user'),
        paths: extraPages.map((page) => page.path),
      }),
    );
    const { wrapper, router } = await openApp();
    const nav = wrapper.get('nav[aria-label="已打开的页面"]');
    expect(nav.findAll('a')).toHaveLength(20);
    await router.push('/system/sessions');
    expect(router.currentRoute.value.path).toBe('/');
    await nav.get('[data-page-tab="capacity-test-0"] button').trigger('click');
    await router.push('/system/sessions');
    expect(router.currentRoute.value.path).toBe('/system/sessions');
    expect(nav.findAll('a')).toHaveLength(20);
  } finally {
    pageRoutes.splice(pageCount);
    routes.splice(routeCount);
  }
});

test('hidden user queries pause, resume stale reads and retain shared data when the tab closes', async () => {
  const { runtime, router, wrapper } = await openApp('/system/users');
  const departmentKey = ['test-session', 'departments-tree', 'enabled'];
  const departments = runtime.client.getQueryCache().find({ queryKey: departmentKey, exact: true });
  expect(departments?.isActive()).toBe(true);
  await router.push('/system/sessions');
  await flushPromises();
  expect(departments?.isActive()).toBe(false);
  const reads = departments!.state.dataUpdateCount;
  await runtime.client.invalidateQueries({ queryKey: departmentKey });
  expect(departments!.state.dataUpdateCount).toBe(reads);
  await router.push('/system/users');
  await vi.waitFor(() => expect(departments!.state.dataUpdateCount).toBeGreaterThan(reads));
  await router.push('/system/sessions');
  await wrapper.get('button[aria-label="关闭用户管理标签"]').trigger('click');
  await flushPromises();
  expect(departments!.getObserversCount()).toBe(0);
  expect(runtime.client.getQueryData(departmentKey)).toEqual([]);
});
