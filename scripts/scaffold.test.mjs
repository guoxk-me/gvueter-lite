import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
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
  // AI modified: pnpm may relink packages while running scripts, so each fixture owns its install.
  command(destination, 'pnpm', [
    'install',
    '--frozen-lockfile',
    '--prefer-offline',
    '--ignore-scripts',
  ]);
}
test('previews, generates and compiles the paired module, in a temporary copy', async () => {
  const fixture = mkdtempSync(join(tmpdir(), 'gvueter-scaffold-'));
  const front = join(fixture, 'gvueter-lite');
  const back = join(fixture, 'gnester-lite');
  const run = (file, args) =>
    command(front, process.execPath, ['scripts/' + file + '.mjs', ...args]);
  try {
    copyProject(root, front);
    copyProject(resolve(root, '../gnester-lite'), back);
    // AI modified: exercise the installed brand in the same unit suite as a downstream project.
    run('init-project', [
      '--name',
      'my-admin',
      '--brand',
      'MyAdmin',
      '--edition',
      'Pro',
      '--db-name',
      'my_admin',
      '--port',
      '3100',
      '--apply',
    ]);
    const routes = () =>
      ['page-meta.ts', 'routes.ts']
        .map((file) => readFileSync(join(front, 'src/router', file), 'utf8'))
        .join('\n');
    const original = routes();
    const flags = [...feature, '--with-backend', '--apply-backend-wiring'];
    assert.match(run('gen-module', [...flags, '--dry-run']), /CreateProjectsTable/);
    assert.equal(routes(), original);
    assert.ok(!existsSync(join(front, 'src/api/projects')));
    run('gen-module', flags);
    assert.throws(() => run('gen-module', flags), /exists/);
    // AI modified: compile both flavors together to catch permission and wiring collisions.
    const scoped = [
      '--name',
      'contracts-demo',
      '--group',
      'operations',
      '--label',
      'Contracts',
      '--subject',
      'Contract',
      '--fields',
      'title:string:required',
      '--with-data-scope',
    ];
    assert.throws(() => run('gen-module', scoped), /--with-data-scope requires --with-backend/);
    const scopedFlags = [...scoped, '--with-backend', '--apply-backend-wiring'];
    assert.throws(
      () =>
        run(
          'gen-module',
          scopedFlags.map((argument) =>
            argument === 'title:string:required' ? 'createdByUserId:string' : argument,
          ),
        ),
      /Invalid or duplicate field/,
    );
    const afterProjects = routes();
    assert.match(run('gen-module', [...scopedFlags, '--dry-run']), /CreateContractsDemoTable/);
    assert.equal(routes(), afterProjects);
    assert.ok(!existsSync(join(back, 'src/modules/contracts-demo')));
    run('gen-module', scopedFlags);
    assert.ok(existsSync(join(front, 'src/pages/operations/contracts-demo/ContractsDemoPage.vue')));
    assert.ok(
      Object.hasOwn(
        JSON.parse(readFileSync(join(front, 'src/router/menu-groups.json'), 'utf8')),
        'operations',
      ),
    );
    assert.throws(
      () => run('gen-module', [...flags, '--force', '--with-data-scope']),
      /requires a new migration/,
    );
    const projectsMigration = readdirSync(join(back, 'src/database/migrations')).find((file) =>
      file.endsWith('-CreateProjectsTable.ts'),
    );
    const projectsMigrationPath = join(back, 'src/database/migrations', projectsMigration);
    command(back, 'pnpm', ['exec', 'prettier', '--write', projectsMigrationPath]);
    const originalMigration = readFileSync(projectsMigrationPath, 'utf8');
    run('gen-module', [...flags, '--force']);
    assert.equal(readFileSync(projectsMigrationPath, 'utf8'), originalMigration);
    assert.throws(
      () =>
        run('gen-module', [
          ...flags.map((arg) => (arg === feature.at(-1) ? arg + ',quantity:number' : arg)),
          '--force',
        ]),
      /requires a new migration/,
    );
    assert.equal(readFileSync(projectsMigrationPath, 'utf8'), originalMigration);
    const schema = readFileSync(join(front, 'src/api/contracts-demo/contracts.ts'), 'utf8');
    assert.match(
      schema,
      /recordSchema[\s\S]+createdByUserId:z.uuid\(\),departmentId:z.uuid\(\).nullable\(\)/,
    );
    assert.doesNotMatch(schema.split('export type RecordInput')[0], /createdByUserId|departmentId/);
    const migration = readdirSync(join(back, 'src/database/migrations')).find((name) =>
      name.endsWith('-CreateContractsDemoTable.ts'),
    );
    const sql = readFileSync(join(back, 'src/database/migrations', migration), 'utf8');
    assert.match(sql, /"created_by_user_id" uuid NOT NULL/);
    assert.match(sql, /CREATE INDEX "IDX_contracts_demo_department"/);
    command(back, 'pnpm', ['typecheck']);
    command(back, 'pnpm', ['lint']);
    command(back, 'pnpm', ['test']);
    command(back, 'pnpm', ['run', 'openapi:export']);
    if (process.env.SCAFFOLD_TEST_POSTGRES === '1') {
      cpSync(join(root, 'scripts/fixtures/scoped-module.mjs'), join(back, 'scoped-module.mjs'));
      command(back, process.execPath, ['scoped-module.mjs', migration.replace(/\.ts$/, '.js')]);
    }
    run('check-api-contract', ['--strict']);
    command(back, 'pnpm', ['check:boundaries']);
    assert.match(routes(), /ProjectsPage/);
    assert.match(routes(), /name: 'server-error'/);
    for (const lang of ['zh-CN', 'en-US']) {
      const locale = await import(join(front, 'src/locales/' + lang + '.ts'));
      const messages = lang === 'zh-CN' ? locale.zhCN : locale.enUS;
      assert.equal(messages.nav.pages.projects, '项目管理');
      assert.ok(messages.pages.system);
    }
    command(front, 'pnpm', ['run', 'type-check']);
    command(front, 'pnpm', ['run', 'lint']);
    command(front, 'pnpm', ['run', 'check:boundaries']);
    command(front, 'pnpm', ['exec', 'vp', 'test', 'run', '--maxWorkers=2']);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
