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
  writeFileSync,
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
test('previews, generates and compiles the paired module, and cleans only a temporary copy', async () => {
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
    assert.match(run('clean-demo', []), /delete/);
    assert.ok(existsSync(join(front, 'src/pages/components/forms')));
    const businessPage = join(front, 'src/pages/components/forms/BusinessApproval.vue');
    writeFileSync(businessPage, '<template><div>Approval</div></template>');
    run('clean-demo', ['--keep-contacts', '--apply']);
    assert.ok(existsSync(join(front, 'src/pages/system/contacts')));
    run('clean-demo', ['--apply']);
    assert.ok(!existsSync(join(front, 'src/pages/system/contacts')));
    assert.ok(existsSync(businessPage));
    assert.doesNotMatch(routes(), /import\('\.\.\/pages\/components\//);
    assert.match(routes(), /ProjectsPage/);
    // AI modified: cleanup drops preview routes while retaining the genuine error pages and project resources.
    assert.doesNotMatch(routes(), /path: '\/examples\/|import\('\.\.\/pages\/examples\//);
    assert.match(routes(), /AboutPage/);
    assert.match(routes(), /path: '\/resources\/license'/);
    assert.match(routes(), /name: 'repository'/);
    assert.match(routes(), /name: 'server-error'/);
    assert.ok(!existsSync(join(front, 'src/pages/examples/result/ResultSuccessPage.vue')));
    assert.ok(!existsSync(join(front, 'src/pages/examples/result/ResultFailPage.vue')));

    // AI modified: a generated module must keep its navigation label after both cleanup modes.
    for (const lang of ['zh-CN', 'en-US']) {
      const locale = await import(join(front, 'src/locales/' + lang + '.ts'));
      const messages = lang === 'zh-CN' ? locale.zhCN : locale.enUS;
      assert.equal(messages.nav.pages.projects, '项目管理');
      assert.ok(messages.pages.system);
      assert.ok(messages.pages.about);
      for (const key of ['contacts', 'tables', 'forms', 'result'])
        assert.ok(!(key in messages.pages));
    }
    assert.ok(!existsSync(join(front, 'src/pages/components/detail')));
    assert.ok(existsSync(join(front, 'src/components/descriptions/Descriptions.vue')));
    assert.match(routes(), /SystemMonitorPage/);
    assert.ok(!existsSync(join(front, 'tests/e2e/detail.spec.ts')));
    assert.doesNotMatch(readFileSync(join(front, 'playwright.config.ts'), 'utf8'), /detail\.spec/);
    const retainedSpec = readFileSync(join(front, 'tests/e2e/advanced-template.spec.ts'), 'utf8');
    assert.doesNotMatch(retainedSpec, /\/components\/detail/);
    assert.match(retainedSpec, /\/system\/monitor/);
    command(front, 'vp', ['run', 'type-check']);
    command(front, 'vp', ['run', 'lint']);
    command(front, 'vp', ['run', 'check:boundaries']);
    command(front, 'vp', ['test', 'run', '--maxWorkers=2']);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
