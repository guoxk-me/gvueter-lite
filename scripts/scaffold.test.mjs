import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const feature = [
  '--name',
  'projects',
  '--label',
  '项目管理',
  '--group',
  'system',
  '--subject',
  'Project',
  '--fields',
  'code:string:required,name:string:required,status:enum(draft|active|archived),budget:number,enabled:boolean',
];
function command(cwd, program, args) {
  try {
    return execFileSync(program, args, { cwd, encoding: 'utf8', stdio: 'pipe' });
  } catch (error) {
    throw Error(String(error.stdout) + '\n' + String(error.stderr));
  }
}
function copyProject(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const name of command(source, 'git', ['ls-files', '-co', '--exclude-standard', '-z'])
    .split('\0')
    .filter(Boolean)) {
    if (!existsSync(join(source, name))) continue;
    mkdirSync(dirname(join(destination, name)), { recursive: true });
    cpSync(join(source, name), join(destination, name));
  }
  symlinkSync(resolve(source, 'node_modules'), join(destination, 'node_modules'), 'dir');
}
test('previews, generates and compiles the paired module, and cleans only a temporary copy', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'gvueter-scaffold-'));
  const front = join(fixture, 'gvueter-lite'),
    back = join(fixture, 'gnester-lite');
  const run = (file, args) =>
    command(front, process.execPath, ['scripts/' + file + '.mjs', ...args]);
  try {
    copyProject(root, front);
    copyProject(resolve(root, '../gnester-lite'), back);
    const routes = () => readFileSync(join(front, 'src/router/routes.ts'), 'utf8');
    const original = routes();
    const flags = [...feature, '--with-backend', '--apply-backend-wiring'];
    assert.match(run('gen-module', [...flags, '--dry-run']), /CreateProjectsTable/);
    assert.equal(routes(), original);
    assert.ok(!existsSync(join(front, 'src/api/projects')));
    run('gen-module', flags);
    assert.throws(() => run('gen-module', flags), /exists/);
    command(back, 'pnpm', ['typecheck']);
    command(back, 'pnpm', ['check:boundaries']);
    assert.match(run('clean-demo', []), /delete/);
    assert.ok(existsSync(join(front, 'src/pages/components/forms')));
    run('clean-demo', ['--keep-contacts', '--apply']);
    assert.ok(existsSync(join(front, 'src/pages/system/contacts')));
    run('clean-demo', ['--apply']);
    assert.ok(!existsSync(join(front, 'src/pages/system/contacts')));
    assert.doesNotMatch(routes(), /import\('\.\.\/pages\/components\//);
    assert.match(routes(), /ProjectsPage/);
    command(front, 'vp', ['run', 'type-check']);
    command(front, 'vp', ['run', 'check:boundaries']);
    command(front, 'vp', ['test', 'run', '--maxWorkers=2']);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
