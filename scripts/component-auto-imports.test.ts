// @vitest-environment node
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { discoverPublicComponents } from './component-auto-imports.ts';

function componentFixture(files: Record<string, string>, check: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'gvueter-components-'));
  try {
    for (const [path, source] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), source);
    }
    check(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('only public Vue exports enter component resolution; helpers and private pages stay explicit', () => {
  componentFixture(
    {
      'src/components/ui/button/index.ts': `
      export { default as Button } from './Button.vue';
      export const buttonVariants = () => '';
      export type { ButtonProps } from './types';
      // export { default as Commented } from './Commented.vue';
    `,
      'src/components/ui/button/InternalButton.vue': '<template><button /></template>',
      'src/components/ui/input/index.ts': `export {
      default as Input,
      type InputProps,
    } from './Input.vue';`,
      'src/components/form/index.ts': `export { default as SchemaForm } from './SchemaForm.vue';`,
      'src/components/modal/DiscardDialog.vue': '<template><dialog /></template>',
      'src/pages/users/index.ts': `export { default as PrivatePage } from './PrivatePage.vue';`,
      'src/api/index.ts': 'export const loadUsers = () => [];',
    },
    (root) => {
      expect(discoverPublicComponents(root)).toEqual([
        { name: 'SchemaForm', from: '@/components/form' },
        { name: 'Button', from: '@/components/ui/button' },
        { name: 'Input', from: '@/components/ui/input' },
      ]);
    },
  );
});

test('duplicate public names fail instead of silently selecting a component', () => {
  componentFixture(
    {
      'src/components/form/index.ts': `export { default as Shared } from './Form.vue';`,
      'src/components/table/index.ts': `export { default as Shared } from './Table.vue';`,
    },
    (root) =>
      expect(() => discoverPublicComponents(root)).toThrow('Duplicate public component: Shared'),
  );
});

test('checked-in declarations cover every public component without exposing internal helpers', () => {
  const declarations = readFileSync('src/types/components.d.ts', 'utf8');
  const components = discoverPublicComponents(resolve('.'));
  expect(components.length).toBeGreaterThan(50);
  for (const { name, from } of components)
    expect(declarations).toContain(`${name}: typeof import('${from}')['${name}']`);
  const declaredNames = [...declarations.matchAll(/^    (\w+):/gm)].map((entry) => entry[1]);
  expect(declaredNames.sort()).toEqual(components.map(({ name }) => name).sort());
  expect(declarations).not.toContain('DiscardDialog');
  expect(declarations).not.toContain('buttonVariants');
  expect(declarations).not.toContain('@/pages/');
});
