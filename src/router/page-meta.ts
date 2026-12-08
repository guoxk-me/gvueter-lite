import groupParents from './menu-groups.json';
import type { RoutePermission } from '../auth/permissions';

export type ShellIcon =
  | 'charts'
  | 'pages'
  | 'result-success'
  | 'result-fail'
  | 'exception'
  | 'monitor'
  | 'login-security'
  | 'about'
  | 'license'
  | 'external'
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
export type MenuGroup = keyof typeof groupParents;
export type ExpandedMenuGroups = Partial<Record<MenuGroup, boolean>>;
export type PageTitleKey =
  | 'nav.pages.user-detail'
  | 'nav.pages.license'
  | 'nav.pages.repository'
  | 'nav.pages.about'
  | 'nav.pages.result-success'
  | 'nav.pages.result-fail'
  | 'nav.pages.exception-403'
  | 'nav.pages.exception-404'
  | 'nav.pages.exception-500'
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
export type MenuBadge = 'unreadNotifications';

export interface ShellPage {
  name: string;
  path: string;
  meta: {
    titleKey: PageTitleKey;
    icon: ShellIcon;
    group?: MenuGroup;
    badge?: MenuBadge;
    frame?: { document: 'license' } | { url: string };
    hiddenInSidebar?: boolean;
    keepAlive?: boolean;
    parentPage?: string;
    permission?: RoutePermission;
  };
}
// AI modified: group identifiers and parent relationships share one source with the module generator.
export const menuGroups = Object.keys(groupParents) as MenuGroup[];

// AI modified: generated groups can use the default icon until they choose their own.
const groupIcons: Partial<Record<MenuGroup, ShellIcon>> = {
  components: 'components',
  'component-forms': 'form',
  'component-tables': 'table',
  pages: 'pages',
  result: 'result-success',
  exception: 'exception',
  system: 'settings',
  monitor: 'monitor',
  about: 'about',
};

export function menuAncestors(group?: MenuGroup): MenuGroup[] {
  const ancestors: MenuGroup[] = [];
  while (group) {
    if (ancestors.includes(group) || !Object.hasOwn(groupParents, group))
      throw new Error('Invalid menu ancestry: ' + [...ancestors, group].join(' → '));
    ancestors.unshift(group);
    // AI modified: top-level groups use null in the shared menu registry.
    group = (groupParents[group] as MenuGroup | null) ?? undefined;
  }
  return ancestors;
}

export const shellPages = [
  {
    path: '/about',
    name: 'about',
    meta: {
      titleKey: 'nav.pages.about',
      icon: 'about',
      group: 'about',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/examples/result/success',
    name: 'result-success',
    meta: {
      titleKey: 'nav.pages.result-success',
      icon: 'result-success',
      group: 'result',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/examples/result/fail',
    name: 'result-fail',
    meta: {
      titleKey: 'nav.pages.result-fail',
      icon: 'result-fail',
      group: 'result',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/examples/exception/403',
    name: 'exception-403',
    meta: {
      titleKey: 'nav.pages.exception-403',
      icon: 'exception',
      group: 'exception',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/examples/exception/404',
    name: 'exception-404',
    meta: {
      titleKey: 'nav.pages.exception-404',
      icon: 'exception',
      group: 'exception',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/examples/exception/500',
    name: 'exception-500',
    meta: {
      titleKey: 'nav.pages.exception-500',
      icon: 'exception',
      group: 'exception',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/resources/license',
    name: 'license',
    meta: {
      titleKey: 'nav.pages.license',
      icon: 'license',
      group: 'about',
      frame: { document: 'license' },
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/system/users/:id',
    name: 'user-detail',
    meta: {
      titleKey: 'nav.pages.user-detail',
      icon: 'users',
      group: 'system',
      parentPage: 'users',
      hiddenInSidebar: true,
      keepAlive: true,
      permission: { superAdminOnly: true },
    },
  },
  { path: '/', name: 'home', meta: { titleKey: 'nav.pages.home', icon: 'home' } },
  {
    path: '/notifications',
    name: 'notifications',
    meta: {
      titleKey: 'nav.pages.notifications',
      icon: 'notifications',
      badge: 'unreadNotifications',
    },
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
      group: 'component-forms',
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
      group: 'component-forms',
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
      group: 'component-forms',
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
      group: 'component-tables',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/tree-table',
    name: 'tree-table',
    meta: {
      titleKey: 'nav.pages.tree-table',
      icon: 'table',
      group: 'component-tables',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/grouped-table',
    name: 'grouped-table',
    meta: {
      titleKey: 'nav.pages.grouped-table',
      icon: 'table',
      group: 'component-tables',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/fixed-table',
    name: 'fixed-table',
    meta: {
      titleKey: 'nav.pages.fixed-table',
      icon: 'table',
      group: 'component-tables',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/expandable-table',
    name: 'expandable-table',
    meta: {
      titleKey: 'nav.pages.expandable-table',
      icon: 'table',
      group: 'component-tables',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/charts',
    name: 'charts',
    meta: {
      titleKey: 'nav.pages.charts',
      icon: 'charts',
      group: 'components',
      permission: { action: 'read', subject: 'Components' },
    },
  },
  {
    path: '/components/detail',
    name: 'detail',
    meta: {
      titleKey: 'nav.pages.detail',
      icon: 'pages',
      group: 'pages',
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
    path: '/system/monitor',
    name: 'monitor',
    meta: {
      titleKey: 'nav.pages.monitor',
      icon: 'monitor',
      group: 'monitor',
      keepAlive: true,
      permission: { superAdminOnly: true },
    },
  },
  {
    path: '/system/sessions',
    name: 'sessions',
    meta: {
      titleKey: 'nav.pages.sessions',
      icon: 'sessions',
      group: 'monitor',
      permission: { superAdminOnly: true },
    },
  },
  {
    path: '/system/login-security',
    name: 'login-security',
    meta: {
      titleKey: 'nav.pages.login-security',
      icon: 'login-security',
      group: 'monitor',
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
      group: 'monitor',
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
      group: 'monitor',
      permission: { superAdminOnly: true },
    },
  },
] as const satisfies readonly ShellPage[];

// AI modified: keep navigation metadata flexible for consumers and require a loader for each page.
export const pageRoutes: ShellPage[] = [...shellPages];
export type ShellPageName = (typeof shellPages)[number]['name'];

// AI modified: off-site destinations belong to the menu and never become local routes or tabs.
export interface MenuDestination extends ShellPage {
  external?: true;
}
export const menuDestinations: MenuDestination[] = [
  ...pageRoutes,
  {
    name: 'repository',
    path: 'https://github.com/guoxk-me/gvueter-lite',
    external: true,
    meta: {
      titleKey: 'nav.pages.repository',
      icon: 'external',
      group: 'about',
      permission: { action: 'read', subject: 'Components' },
    },
  },
];

export function trustedMenuUrl(address: string): string {
  const url = new URL(address);
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Menu destinations require an HTTPS address without credentials');
  return url.href;
}

export interface MenuBranch {
  id: MenuGroup;
  icon: ShellIcon;
  pages: MenuDestination[];
  children: MenuBranch[];
}

// AI modified: only visible descendants create branches, so empty ancestors disappear at every depth.
export function visibleMenu(
  canVisit: (permission?: RoutePermission) => boolean,
  destinations = menuDestinations,
) {
  const roots: MenuDestination[] = [];
  const groups: MenuBranch[] = [];
  const branches = new Map<MenuGroup, MenuBranch>();
  for (const page of destinations) {
    if (page.meta.hiddenInSidebar || !canVisit(page.meta.permission)) continue;
    if (!page.meta.group) {
      roots.push(page);
      continue;
    }
    let siblings = groups;
    let group: MenuBranch | undefined;
    for (const id of menuAncestors(page.meta.group)) {
      group = branches.get(id);
      if (!group) {
        group = { id, icon: groupIcons[id] ?? 'components', pages: [], children: [] };
        branches.set(id, group);
        siblings.push(group);
      }
      siblings = group.children;
    }
    group?.pages.push(page);
  }
  // The source order of groups stays stable when permissions remove their first pages.
  const sortByRegistry = (siblings: MenuBranch[]) => {
    siblings.sort((a, b) => menuGroups.indexOf(a.id) - menuGroups.indexOf(b.id));
    for (const group of siblings) sortByRegistry(group.children);
  };
  sortByRegistry(groups);
  return { roots, groups };
}
