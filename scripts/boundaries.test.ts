// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { parse } from 'vue/compiler-sfc';
import ts from 'typescript';

const cli = resolve('node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
const config = resolve('dependency-cruiser.config.mjs');

function checkFixture(files: Record<string, string>) {
  const fixture = mkdtempSync(join(tmpdir(), 'gvueter-boundaries-'));
  try {
    for (const [filename, contents] of Object.entries(files)) {
      const target = join(fixture, filename);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, contents);
    }
    writeFileSync(
      join(fixture, 'tsconfig.app.json'),
      JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
    );
    return spawnSync(process.execPath, [cli, '--config', config, '--output-type', 'err', 'src'], {
      cwd: fixture,
      encoding: 'utf8',
    });
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

test('boundary CLI rejects alias, type-only, re-export, dynamic and SFC violations', () => {
  const check = checkFixture({
    'src/features/a/one.ts': 'export * from "../b/two"; export * from "../../pages/private";',
    'src/features/b/two.ts': 'export const two = 2;',
    'src/pages/profile/index.ts':
      'export * from "../system/users/private"; export * from "../home/card";',
    'src/pages/home/card.ts': 'export const home = 1;',
    'src/pages/private.ts': 'export const privatePage = 1;',
    'src/utils/bad.ts': 'export * from "../features/a/one";',
    'src/api/users/index.ts': 'export type { Props } from "@/components/ui/props";',
    'src/components/ui/props.ts': 'export interface Props { title: string }',
    'src/components/form/index.ts': 'export { users } from "../../api/users/requests";',
    'src/api/users/requests.ts': 'export const users = [];',
    'src/pages/system/roles/index.ts': 'export const privatePage = import("../users/private");',
    'src/pages/system/users/private.ts': 'export const secret = 1;',
    'src/components/table/Invalid.vue':
      '<script setup lang="ts">import type { User } from "@/pages/system/users/types"; defineProps<{ user: User }>();</script><template><p>Fixture</p></template>',
    'src/pages/system/users/types.ts': 'export interface User { id: string }',
    'src/types/leak.ts': 'export * from "../api/users/requests";',
    'src/locales/bad.ts': 'export { users } from "@/api/users/requests";',
  });
  expect(check.status, check.stderr).toBeGreaterThan(0);
  expect(check.stdout).toContain('api-only-transport-and-contracts');
  expect(check.stdout).toContain('shared-not-business');
  expect(check.stdout).toContain('locales-pure');
  for (const rule of [
    'features-not-pages-or-layouts',
    'feature-private',
    'types-pure',
    'utils-pure',
    'page-private',
  ])
    expect(check.stdout).toContain(rule);
  for (const target of ['src/pages/system/users/private.ts', 'src/pages/home/card.ts'])
    expect(check.stdout).toContain(
      'top-level-page-private: src/pages/profile/index.ts → ' + target,
    );
  expect(check.stdout).toContain('Invalid.vue');
  expect(check.stdout).not.toContain('no-unresolved');
}, 30_000);

test('boundary CLI accepts local page code, public UI and API transport contracts', () => {
  const check = checkFixture({
    'src/features/a/one.ts': 'export * from "./two"; export * from "../../utils/helper";',
    'src/features/a/two.ts': 'export const two = 2;',
    'src/pages/home/index.ts': 'export * from "./card";',
    'src/pages/home/card.ts': 'export const home = 1;',
    'src/utils/helper.ts': 'export type { Shared } from "../types/pure";',
    'src/types/pure.ts': 'export interface Shared { id: string }',
    'src/pages/system/users/index.ts':
      'export { title } from "./private"; export { users } from "@/api/users";',
    'src/pages/system/users/private.ts': 'export const title = "users";',
    'src/api/users/index.ts':
      'import type { User } from "@/types/user"; import { request } from "@/http/request"; export const users: User[] = request();',
    'src/types/user.ts': 'export interface User { id: string }',
    'src/http/request.ts': 'export const request = () => [];',
    'src/components/form/index.ts': 'export { button } from "@/components/ui/button";',
    'src/components/ui/button.ts': 'export const button = "button";',
  });
  expect(check.status, check.stdout + check.stderr).toBe(0);
}, 30_000);

// AI modified: dependency rules cannot detect a runtime constant declared without imports.
test('shared type modules erase completely at runtime', () => {
  for (const filename of readdirSync('src/types', { recursive: true, encoding: 'utf8' })) {
    if (!filename.endsWith('.ts')) continue;
    const source = readFileSync(join('src/types', filename), 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        verbatimModuleSyntax: true,
        removeComments: true,
      },
    });
    expect(outputText.trim(), filename).toMatch(/^(?:export \{\};)?$/);
  }
});

test('the production dependency graph satisfies the same rules', () => {
  expect(() =>
    execFileSync(process.execPath, [cli, '--config', config, 'src'], { encoding: 'utf8' }),
  ).not.toThrow();
}, 30_000);

// AI modified: dev-only import exceptions must not allow mocks into shared or transport code.
test('application cannot import tests, mock internals or the MSW virtual bootstrap', () => {
  const check = checkFixture({
    'src/main.ts': 'import "../tests/seed"; import "virtual:msw"; import "./missing";',
    'tests/seed.ts': 'export const contacts = [];',
    'src/http/request.ts': 'import "../mocks/contacts/seed";',
    'src/mocks/contacts/seed.ts': 'export const contacts = [];',
  });
  expect(check.status).toBeGreaterThan(0);
  expect(check.stdout).toContain('application-not-tests');
  expect(check.stdout).toContain('mock-entry-only');
  expect(check.stdout).toContain('mock-virtual-entry-only');
  expect(check.stdout).toContain('no-unresolved');
});

// AI modified: enforce the shared-control boundary while allowing semantic forms, layout and UI internals.
test('business templates use shadcn-vue controls instead of native widgets', () => {
  const nativeControls =
    /<(button|input|select|textarea|label|table|thead|tbody|tfoot|tr|th|td|caption|dialog|details|summary|progress|meter|hr)(?=[\s/>])/g;
  const violations: string[] = [];
  for (const filename of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!filename.endsWith('.vue') || filename.startsWith('components/ui/')) continue;
    const source = readFileSync(join('src', filename), 'utf8');
    const template =
      parse(source).descriptor.template?.content.replace(/<!--[\s\S]*?-->/g, '') ?? '';
    for (const match of template.matchAll(nativeControls))
      violations.push(`${filename}: ${match[1]}`);
    if (/<NativeSelect(?:Option|OptGroup)?(?=[\s/>])/.test(template))
      violations.push(`${filename}: native select popup`);
    if (/from ['"]reka-ui['"]/.test(source)) violations.push(`${filename}: direct Reka primitive`);
  }
  expect(violations).toEqual([]);
});
