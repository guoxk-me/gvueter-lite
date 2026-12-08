import type { RouteRecordRaw } from 'vue-router';
import { shellPages, type ShellPageName } from './page-meta';

// AI modified: only route registration depends on lazy page components.
const componentPages = {
  about: () => import('../pages/about/AboutPage.vue'),
  'result-success': () => import('../pages/examples/result/ResultSuccessPage.vue'),
  'result-fail': () => import('../pages/examples/result/ResultFailPage.vue'),
  'exception-403': () => import('../layouts/ForbiddenPage.vue'),
  'exception-404': () => import('../layouts/NotFoundPage.vue'),
  'exception-500': () => import('../layouts/ServerErrorPage.vue'),
  license: () => import('../layouts/EmbeddedPage.vue'),
  'user-detail': () => import('../pages/system/users/UserDetailPage.vue'),
  detail: () => import('../pages/components/detail/DetailExamplePage.vue'),
  jobs: () => import('../pages/system/jobs/JobsPage.vue'),
  monitor: () => import('../pages/system/monitor/SystemMonitorPage.vue'),
  charts: () => import('../pages/components/charts/ChartsPage.vue'),
  home: () => import('../pages/home/HomePage.vue'),
  notifications: () => import('../pages/notifications/NotificationsPage.vue'),
  profile: () => import('../pages/profile/ProfilePage.vue'),
  forms: () => import('../pages/components/forms/FormsPage.vue'),
  'extended-forms': () => import('../pages/components/forms/ExtendedFormsPage.vue'),
  'complex-forms': () => import('../pages/components/forms/ComplexFormsPage.vue'),
  tables: () => import('../pages/components/tables/BasicTablePage.vue'),
  'tree-table': () => import('../pages/components/tables/TreeTablePage.vue'),
  'grouped-table': () => import('../pages/components/tables/GroupedHeadersPage.vue'),
  'fixed-table': () => import('../pages/components/tables/FixedTablePage.vue'),
  'expandable-table': () => import('../pages/components/tables/ExpandableTablePage.vue'),
  users: () => import('../pages/system/users/UsersPage.vue'),
  roles: () => import('../pages/system/roles/RolesPage.vue'),
  departments: () => import('../pages/system/departments/DepartmentsPage.vue'),
  sessions: () => import('../pages/system/sessions/SessionsPage.vue'),
  'login-security': () => import('../pages/system/login-security/LoginSecurityPage.vue'),
  'audit-logs': () => import('../pages/system/audit-logs/AuditLogsPage.vue'),
  dicts: () => import('../pages/system/dicts/DictsPage.vue'),
  announcements: () => import('../pages/system/announcements/AnnouncementsPage.vue'),
  settings: () => import('../pages/system/settings/SystemSettingsPage.vue'),
  files: () => import('../pages/system/files/FilesPage.vue'),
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
