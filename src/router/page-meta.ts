import type { MessageSchema } from '../locales/zh-CN';
import groupParents from './menu-groups.json';
import type { RoutePermission } from '../auth/permissions';

export type ShellIcon = 'home' | 'users' | 'roles' | 'profile' | 'settings' | 'table';
export type MenuGroup = keyof typeof groupParents;
export type ExpandedMenuGroups = Partial<Record<MenuGroup, boolean>>;
// AI modified: generated pages acquire their title type when the generator registers their translation.
export type PageTitleKey = `nav.pages.${keyof MessageSchema['nav']['pages']}`;

export interface ShellPage {
  name: string;
  path: string;
  meta: {
    titleKey: PageTitleKey;
    icon: ShellIcon;
    group?: MenuGroup;

    hiddenInSidebar?: boolean;
    keepAlive?: boolean;
    parentPage?: string;
    permission?: RoutePermission;
  };
}
// AI modified: group identifiers and parent relationships share one source with the module generator.
export const menuGroups = Object.keys(groupParents) as MenuGroup[];

// AI modified: generated groups can use the default icon until they choose their own.
const groupIcons: Partial<Record<MenuGroup, ShellIcon>> = { system: 'settings' };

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
  { path: '/', name: 'home', meta: { titleKey: 'nav.pages.home', icon: 'home' } },
  {
    path: '/profile',
    name: 'profile',
    meta: { titleKey: 'nav.pages.profile', icon: 'profile', hiddenInSidebar: true },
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
      keepAlive: true,
      icon: 'roles',
      group: 'system',
      permission: { superAdminOnly: true },
    },
  },
] as const satisfies readonly ShellPage[];

// AI modified: keep navigation metadata flexible for consumers and require a loader for each page.
export const pageRoutes: ShellPage[] = [...shellPages];
export type ShellPageName = (typeof shellPages)[number]['name'];

export interface MenuBranch {
  id: MenuGroup;
  icon: ShellIcon;
  pages: ShellPage[];
  children: MenuBranch[];
}

// AI modified: build navigation from registered pages so permission filtering also hides empty groups.
export function visibleMenu(canVisit: (permission?: RoutePermission) => boolean) {
  const roots: ShellPage[] = [];
  const groups: MenuBranch[] = [];
  const branches = new Map<MenuGroup, MenuBranch>();
  for (const page of pageRoutes) {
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
        group = { id, icon: groupIcons[id] ?? 'table', pages: [], children: [] };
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
