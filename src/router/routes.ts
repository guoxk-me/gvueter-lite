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
export type PageTitleKey =
  | 'nav.pages.home'
  | 'nav.pages.contacts'
  | 'nav.pages.forms'
  | 'nav.pages.extended-forms'
  | 'nav.pages.complex-forms'
  | 'nav.pages.tables'
  | 'nav.pages.tree-table'
  | 'nav.pages.grouped-table'
  | 'nav.pages.fixed-table'
  | 'nav.pages.expandable-table'
  | 'nav.pages.users'
  | 'nav.pages.roles';
export type GroupTitleKey = 'nav.groups.components' | 'nav.groups.system';

export interface ShellPage {
  name: string;
  path: string;
  meta: { titleKey: PageTitleKey; icon: ShellIcon; group?: MenuGroup };
}
export const menuGroups = [
  { id: 'components', titleKey: 'nav.groups.components' as GroupTitleKey, icon: 'components' },
  { id: 'system', titleKey: 'nav.groups.system' as GroupTitleKey, icon: 'settings' },
] as const;

export const pageRoutes: ShellPage[] = [
  { path: '/', name: 'home', meta: { titleKey: 'nav.pages.home', icon: 'home' } },
  {
    path: '/contacts',
    name: 'contacts',
    meta: { titleKey: 'nav.pages.contacts', icon: 'contacts' },
  },
  {
    path: '/components/forms',
    name: 'forms',
    meta: { titleKey: 'nav.pages.forms', icon: 'form', group: 'components' },
  },
  {
    path: '/components/extended-forms',
    name: 'extended-forms',
    meta: { titleKey: 'nav.pages.extended-forms', icon: 'form', group: 'components' },
  },
  {
    path: '/components/complex-forms',
    name: 'complex-forms',
    meta: { titleKey: 'nav.pages.complex-forms', icon: 'form', group: 'components' },
  },
  {
    path: '/components/tables',
    name: 'tables',
    meta: { titleKey: 'nav.pages.tables', icon: 'table', group: 'components' },
  },
  {
    path: '/components/tree-table',
    name: 'tree-table',
    meta: { titleKey: 'nav.pages.tree-table', icon: 'table', group: 'components' },
  },
  {
    path: '/components/grouped-table',
    name: 'grouped-table',
    meta: { titleKey: 'nav.pages.grouped-table', icon: 'table', group: 'components' },
  },
  {
    path: '/components/fixed-table',
    name: 'fixed-table',
    meta: { titleKey: 'nav.pages.fixed-table', icon: 'table', group: 'components' },
  },
  {
    path: '/components/expandable-table',
    name: 'expandable-table',
    meta: { titleKey: 'nav.pages.expandable-table', icon: 'table', group: 'components' },
  },
  {
    path: '/system/users',
    name: 'users',
    meta: { titleKey: 'nav.pages.users', icon: 'users', group: 'system' },
  },
  {
    path: '/system/roles',
    name: 'roles',
    meta: { titleKey: 'nav.pages.roles', icon: 'roles', group: 'system' },
  },
];

const componentPages: Record<string, RouteRecordRaw['component']> = {
  forms: () => import('../pages/components/forms/FormsPage.vue'),
  'extended-forms': () => import('../pages/components/forms/ExtendedFormsPage.vue'),
  'complex-forms': () => import('../pages/components/forms/ComplexFormsPage.vue'),
  tables: () => import('../pages/components/tables/BasicTablePage.vue'),
  'tree-table': () => import('../pages/components/tables/TreeTablePage.vue'),
  'grouped-table': () => import('../pages/components/tables/GroupedHeadersPage.vue'),
  'fixed-table': () => import('../pages/components/tables/FixedTablePage.vue'),
  'expandable-table': () => import('../pages/components/tables/ExpandableTablePage.vue'),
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
  ...pageRoutes.map((page) => ({
    ...page,
    // AI modified: component showcase pages exercise shared form and table primitives; other unfinished pages keep their placeholder.
    component: componentPages[page.name] ?? (() => import('../layouts/PlaceholderPage.vue')),
  })),
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../layouts/NotFoundPage.vue'),
  },
];
