import { expect, test } from 'vite-plus/test';
import { menuAncestors, menuGroups, visibleMenu } from './page-meta';

test('menu branches follow source order and hide entire inaccessible subtrees', () => {
  // AI modified: every registered group must lead directly to pages, including generated modules.
  for (const group of menuGroups) expect(menuAncestors(group)).toEqual([group]);
  const restricted = visibleMenu((permission) => !permission);
  expect(restricted.groups).toEqual([]);
  expect(restricted.roots.map((page) => page.name)).toEqual(['home']);
  const allowed = visibleMenu(() => true);
  expect(
    allowed.groups.find((group) => group.id === 'system')?.pages.map((page) => page.name),
  ).toEqual(expect.arrayContaining(['users', 'roles']));
});
