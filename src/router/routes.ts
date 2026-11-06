import type { RouteRecordRaw } from 'vue-router';

export type ShellIcon =
  | 'home'
  | 'contacts'
  | 'components'
  | 'form'
  | 'table'
  | 'settings'
  | 'users'
  | 'roles';
export type MenuGroup = 'components' | 'system';
export interface ShellPage {
  name: string;
  path: string;
  meta: { title: string; icon: ShellIcon; group?: MenuGroup };
}
export const menuGroups = [
  { id: 'components', title: '组件示例', icon: 'components' },
  { id: 'system', title: '系统管理', icon: 'settings' },
] as const;

// AI modified: navigation records still register placeholders; session orchestration does not mount business pages.
export const pageRoutes: ShellPage[] = [
  { path: '/', name: 'home', meta: { title: '首页', icon: 'home' } },
  { path: '/contacts', name: 'contacts', meta: { title: '联系人管理', icon: 'contacts' } },
  {
    path: '/examples/forms',
    name: 'forms',
    meta: { title: '表单示例', icon: 'form', group: 'components' },
  },
  {
    path: '/examples/tables',
    name: 'tables',
    meta: { title: '表格示例', icon: 'table', group: 'components' },
  },
  {
    path: '/system/users',
    name: 'users',
    meta: { title: '用户管理', icon: 'users', group: 'system' },
  },
  {
    path: '/system/roles',
    name: 'roles',
    meta: { title: '角色管理', icon: 'roles', group: 'system' },
  },
];

// AI modified: routing and navigation consume the same records so titles and destinations cannot drift.
export const routes: RouteRecordRaw[] = [
  // AI modified: the login preview is a standalone route, never a sidebar item or page tab.
  {
    path: '/login',
    name: 'login',
    meta: { layout: 'standalone', public: true },
    component: () => import('../pages/auth/login/LoginPage.vue'),
  },
  {
    path: '/session',
    name: 'session-status',
    meta: { layout: 'standalone', public: true },
    component: () => import('../pages/auth/login/SessionStatus.vue'),
  },
  ...pageRoutes.map((page) => ({
    ...page,
    component: () => import('../layouts/PlaceholderPage.vue'),
  })),
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../layouts/NotFoundPage.vue'),
  },
];
