import { expect, test } from 'vite-plus/test';
import {
  menuAncestors,
  menuDestinations,
  pageRoutes,
  trustedMenuUrl,
  visibleMenu,
} from './page-meta';

test('menu branches follow source order and hide entire inaccessible subtrees', () => {
  expect(menuAncestors('resources')).toEqual(['components', 'resources']);
  const destinations = menuDestinations.filter((page) =>
    ['home', 'notifications', 'license', 'repository', 'users'].includes(page.name),
  );
  const restricted = visibleMenu((permission) => !permission, destinations);
  expect(restricted.groups).toEqual([]);
  expect(restricted.roots.map((page) => page.name)).toEqual(['home', 'notifications']);
  const allowed = visibleMenu(() => true, destinations);
  const components = allowed.groups.find((group) => group.id === 'components');
  expect(components?.children[0]?.pages.map((page) => page.name)).toEqual([
    'license',
    'repository',
  ]);
  expect(allowed.groups.map((group) => group.id)).toEqual(['components', 'system']);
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
