import type { RouteRecordRaw } from 'vue-router';
import type { RoutePermission } from '../auth/permissions';

export type ShellIcon =
  | 'jobs'
  | 'home'
  | 'components'
  | 'form'
  | 'table'
  | 'settings'
  | 'users'
  | 'roles'
  | 'sessions'
  | 'audit-logs'
  | 'dicts'
  | 'notifications'
  | 'announcements'
  | 'files'
  | 'departments'
  | 'profile';
export type MenuGroup = 'components' | 'system';
export type PageTitleKey =
  | 'nav.pages.jobs'
  | 'nav.pages.detail'
  | 'nav.pages.monitor'
  | 'nav.pages.charts'
  | 'nav.pages.home'
  | 'nav.pages.notifications'
  | 'nav.pages.profile'
  | 'nav.pages.forms'
  | 'nav.pages.extended-forms'
  | 'nav.pages.complex-forms'
  | 'nav.pages.tables'
  | 'nav.pages.tree-table'
  | 'nav.pages.grouped-table'
  | 'nav.pages.fixed-table'
  | 'nav.pages.expandable-table'
  | 'nav.pages.users'
  | 'nav.pages.roles'
  | 'nav.pages.departments'
  | 'nav.pages.sessions'
  | 'nav.pages.login-security'
  | 'nav.pages.audit-logs'
  | 'nav.pages.dicts'
  | 'nav.pages.announcements'
  | 'nav.pages.files'
  | 'nav.pages.settings';
export type GroupTitleKey = 'nav.groups.components' | 'nav.groups.system';

export interface ShellPage {
  name: string;
  path: string;
  meta: {
    titleKey: PageTitleKey;
    icon: ShellIcon;
    group?: MenuGroup;
    hiddenInSidebar?: boolean;
    keepAlive?: boolean;
    permission?: RoutePermission;
  };
}
export const menuGroups = [
  { id: 'components', titleKey: 'nav.groups.components' as GroupTitleKey, icon: 'components' },
  { id: 'system', titleKey: 'nav.groups.system' as GroupTitleKey, icon: 'settings' },
] as const;

export const pageRoutes: ShellPage[] = [
  { path: '/', name: 'home', meta: { titleKey: 'nav.pages.home', icon: 'home' } },
  {
    path: '/notifications',
    name: 'notifications',
    meta: { titleKey: 'nav.pages.notifications', icon: 'notifications', hiddenInSidebar: true },
  },
  {
    path: '/profile',
    name: 'profile',
    meta: { titleKey: 'nav.pages.profile', icon: 'profile', hiddenInSidebar: true },
  },
  {
    path: '/components/forms',
    name: 'forms',
    meta: {
      titleKey: 'nav.pages.forms',
      keepAlive: true,
      icon: 'form',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/extended-forms',
    name: 'extended-forms',
    meta: {
      titleKey: 'nav.pages.extended-forms',
      keepAlive: true,
      icon: 'form',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/complex-forms',
    name: 'complex-forms',
    meta: {
      titleKey: 'nav.pages.complex-forms',
      keepAlive: true,
      icon: 'form',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/tables',
    name: 'tables',
    meta: {
      titleKey: 'nav.pages.tables',
      keepAlive: true,
      icon: 'table',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/tree-table',
    name: 'tree-table',
    meta: {
      titleKey: 'nav.pages.tree-table',
      icon: 'table',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/grouped-table',
    name: 'grouped-table',
    meta: {
      titleKey: 'nav.pages.grouped-table',
      icon: 'table',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/fixed-table',
    name: 'fixed-table',
    meta: {
      titleKey: 'nav.pages.fixed-table',
      icon: 'table',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/expandable-table',
    name: 'expandable-table',
    meta: {
      titleKey: 'nav.pages.expandable-table',
      icon: 'table',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/charts',
    name: 'charts',
    meta: {
      titleKey: 'nav.pages.charts',
      icon: 'components',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/detail',
    name: 'detail',
    meta: {
      titleKey: 'nav.pages.detail',
      icon: 'components',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/system/users',
    name: 'users',
    meta: {
      titleKey: 'nav.pages.users',
      keepAlive: true,
      icon: 'users',
      group: 'system',
      permission: { superAdminOnly: true },
    },
  },
  {
    path: '/system/roles',
    name: 'roles',
    meta: {
      titleKey: 'nav.pages.roles',
      icon: 'roles',
      group: 'system',
      permission: { superAdminOnly: true },
    },
  },
  {
    path: '/system/departments',
    name: 'departments',
    meta: {
      titleKey: 'nav.pages.departments',
      icon: 'departments',
      group: 'system',
      permission: { action: 'read', subject: 'Department' },
    },
  },
  {
    path: '/system/sessions',
    name: 'sessions',
    meta: {
      titleKey: 'nav.pages.sessions',
      icon: 'sessions',
      group: 'system',
      permission: { superAdminOnly: true },
    },
  },
  {
    path: '/system/login-security',
    name: 'login-security',
    meta: {
      titleKey: 'nav.pages.login-security',
      icon: 'audit-logs',
      group: 'system',
      permission: { action: 'read', subject: 'AuditLog' },
      keepAlive: true,
    },
  },
  {
    path: '/system/audit-logs',
    name: 'audit-logs',
    meta: {
      titleKey: 'nav.pages.audit-logs',
      icon: 'audit-logs',
      group: 'system',
      permission: { action: 'read', subject: 'AuditLog' },
    },
  },
  {
    path: '/system/dicts',
    name: 'dicts',
    meta: {
      titleKey: 'nav.pages.dicts',
      icon: 'dicts',
      group: 'system',
      permission: { action: 'manage', subject: 'Dict' },
    },
  },
  {
    path: '/system/announcements',
    name: 'announcements',
    meta: {
      titleKey: 'nav.pages.announcements',
      icon: 'announcements',
      group: 'system',
      permission: { action: 'manage', subject: 'Announcement' },
    },
  },
  {
    path: '/system/settings',
    name: 'settings',
    meta: {
      titleKey: 'nav.pages.settings',
      icon: 'settings',
      group: 'system',
      keepAlive: true,
      permission: { action: 'manage', subject: 'Setting' },
    },
  },
  {
    path: '/system/files',
    name: 'files',
    meta: {
      titleKey: 'nav.pages.files',
      icon: 'files',
      group: 'system',
      permission: { action: 'manage', subject: 'File' },
    },
  },
  {
    path: '/system/jobs',
    name: 'jobs',
    meta: {
      titleKey: 'nav.pages.jobs',
      icon: 'jobs',
      group: 'system',
      permission: { superAdminOnly: true },
    },
  },
  {
    path: '/system/monitor',
    name: 'monitor',
    meta: {
      titleKey: 'nav.pages.monitor',
      icon: 'sessions',
      group: 'system',
      keepAlive: true,
      permission: { superAdminOnly: true },
    },
  },
];

const componentPages: Record<string, RouteRecordRaw['component']> = {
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
};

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
  ...pageRoutes.map((page) => ({
    ...page,
    // AI modified: component showcase pages exercise shared form and table primitives; other unfinished pages keep their placeholder.
    component: componentPages[page.name] ?? (() => import('../layouts/PlaceholderPage.vue')),
  })),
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
