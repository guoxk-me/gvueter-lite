import { expect, test } from 'vite-plus/test';
import {
  menuAncestors,
  menuDestinations,
  menuGroups,
  pageRoutes,
  trustedMenuUrl,
  visibleMenu,
} from './page-meta';

test('menu branches follow source order and hide entire inaccessible subtrees', () => {
  // AI modified: every registered group must lead directly to pages, including generated modules.
  for (const group of menuGroups) expect(menuAncestors(group)).toEqual([group]);
  const destinations = [
    ...menuDestinations.filter((page) =>
      ['home', 'notifications', 'license', 'repository', 'users', 'monitor'].includes(page.name),
    ),
    ...(
      ['components', 'component-forms', 'component-tables', 'pages', 'result', 'exception'] as const
    ).map((group) => ({
      name: group,
      path: '/' + group,
      meta: {
        titleKey: 'nav.pages.detail' as const,
        icon: 'pages' as const,
        group,
        permission: { superAdminOnly: true as const },
      },
    })),
  ];
  const restricted = visibleMenu((permission) => !permission, destinations);
  expect(restricted.groups).toEqual([]);
  expect(restricted.roots.map((page) => page.name)).toEqual(['home', 'notifications']);
  const allowed = visibleMenu(() => true, destinations);
  expect(allowed.groups.map(({ id, icon }) => [id, icon])).toEqual([
    ['components', 'components'],
    ['component-forms', 'form'],
    ['component-tables', 'table'],
    ['pages', 'pages'],
    ['result', 'result-success'],
    ['exception', 'exception'],
    ['system', 'settings'],
    ['monitor', 'monitor'],
    ['about', 'about'],
  ]);
  expect(allowed.groups.every((group) => group.children.length === 0)).toBe(true);
  expect(allowed.groups.at(-1)?.pages.map((page) => page.name)).toEqual(['license', 'repository']);
  expect(pageRoutes.some((page) => page.name === 'repository')).toBe(false);
  expect(allowed.roots.find((page) => page.name === 'notifications')?.meta.badge).toBe(
    'unreadNotifications',
  );
});

test('remote frame and link addresses require credential-free HTTPS', () => {
  expect(trustedMenuUrl('https://docs.example.com/report')).toBe('https://docs.example.com/report');
  for (const address of [
    'javascript:alert(1)',
    '//external.example',
    'data:text/html,test',
    'https://user:secret@example.com',
    'http://example.com',
  ]) {
    expect(() => trustedMenuUrl(address)).toThrow();
  }
});
