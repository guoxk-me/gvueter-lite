import type { RouteRecordRaw } from 'vue-router';
import { shellPages, type ShellPageName } from './page-meta';

// AI modified: only route registration depends on lazy page components.
const componentPages = {
  home: () => import('../pages/home/HomePage.vue'),

  profile: () => import('../pages/profile/ProfilePage.vue'),

  users: () => import('../pages/system/users/UsersPage.vue'),
  roles: () => import('../pages/system/roles/RolesPage.vue'),
} satisfies Record<ShellPageName, NonNullable<RouteRecordRaw['component']>>;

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
  {
    path: '/change-password',
    name: 'change-password',
    meta: { layout: 'standalone' },
    component: () => import('../pages/auth/login/ChangePasswordPage.vue'),
  },
  ...shellPages.map((page) => ({
    props: true,
    ...page,
    component: componentPages[page.name],
  })),
  { path: '/500', name: 'server-error', component: () => import('../layouts/ServerErrorPage.vue') },
  {
    path: '/forbidden',
    name: 'forbidden',
    component: () => import('../layouts/ForbiddenPage.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../layouts/NotFoundPage.vue'),
  },
];
