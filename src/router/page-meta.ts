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
type GroupTitleKey = 'nav.groups.components' | 'nav.groups.system';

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

export const shellPages = [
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
] as const satisfies readonly ShellPage[];

// AI modified: keep navigation metadata flexible for consumers and require a loader for each page.
export const pageRoutes: ShellPage[] = [...shellPages];
export type ShellPageName = (typeof shellPages)[number]['name'];
