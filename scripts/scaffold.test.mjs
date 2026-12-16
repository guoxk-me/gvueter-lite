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
      /recordSchema[\s\S]+createdByUserId:\s*z.uuid\(\),\s*departmentId:\s*z.uuid\(\).nullable\(\)/,
    );
    assert.doesNotMatch(schema.split('export type RecordInput')[0], /createdByUserId|departmentId/);
    const migration = readdirSync(join(back, 'src/database/migrations')).find((name) =>
      name.endsWith('-CreateContractsDemoTable.ts'),
    );
    const sql = readFileSync(join(back, 'src/database/migrations', migration), 'utf8');
    assert.match(sql, /"created_by_user_id" uuid NOT NULL/);
    assert.match(sql, /CREATE INDEX "IDX_contracts_demo_department"/);
    // AI modified: compile a localized, filterable module alongside both legacy variants.
    const products = [
      '--config',
      'scripts/fixtures/products.json',
      '--with-backend',
      '--with-data-scope',
      '--apply-backend-wiring',
    ];
    assert.throws(() => run('gen-module', [...products, '--filters', 'missing']), /Unknown filter/);
    assert.match(run('gen-module', [...products, '--dry-run']), /generated-products.spec.ts/);
    assert.ok(!existsSync(join(front, 'src/api/products')));
    run('gen-module', products);
    // AI modified: reconfigure a formatted module, then restore the original before compilation.
    const configFile = join(front, 'scripts/fixtures/products.json');
    const initial = readFileSync(configFile, 'utf8');
    writeFileSync(
      configFile,
      JSON.stringify({
        ...JSON.parse(initial),
        label: '商品目录',
        labelEn: 'Revised Product List',
        crudPermissions: false,
      }),
    );
    run('gen-module', [...products, '--force']);
    assert.match(
      routes(),
      /name: 'products',[\s\S]*?permission: \{ action: 'manage', subject: 'Product' \}/,
    );
    assert.match(
      readFileSync(join(front, 'src/locales/en-US/core.ts'), 'utf8'),
      /products: 'Revised Product List'/,
    );
    assert.match(
      readFileSync(join(front, 'src/locales/zh-CN/core.ts'), 'utf8'),
      /products: '商品目录'/,
    );
    writeFileSync(configFile, initial);
    run('gen-module', [...products, '--force']);
    assert.equal(routes().match(/name: 'products'/g)?.length, 1);
    assert.match(
      routes(),
      /name: 'products',[\s\S]*?permission: \{ action: 'read', subject: 'Product' \}/,
    );
    assert.match(readFileSync(join(front, 'src/locales/en-US/core.ts'), 'utf8'), /Products/);
    assert.match(
      readFileSync(join(front, 'src/pages/catalog/products/labels.ts'), 'utf8'),
      /Product name/,
    );
    assert.match(
      readFileSync(join(back, 'src/modules/products/products.service.ts'), 'utf8'),
      /ownership\(allowedUserIds\)[\s\S]+ILike/,
    );
    const controller = readFileSync(
      join(back, 'src/modules/identity/products.controller.ts'),
      'utf8',
    );
    for (const action of ['read', 'create', 'update', 'delete'])
      assert.ok(controller.includes("RequirePermission('" + action + "', 'Product')"));
    command(back, 'pnpm', ['typecheck']);
    command(back, 'pnpm', ['lint']);
    command(back, 'pnpm', ['test']);
    command(back, 'pnpm', ['run', 'openapi:export']);
    // AI modified: exercise compiled parsers, including aggregate errors and valid defaults.
    const { readProducts } = await import(join(back, 'dist/modules/products/products.types.js'));
    assert.throws(
      () =>
        readProducts({
          title: ' ',
          category: 'unknown',
          publishedOn: '2026-02-30',
          cover: 'bad-url',
        }),
      {
        status: 400,
        code: 'VALIDATION_FAILED',
        safeMessage: '字段无效',
        fieldErrors: {
          title: '值无效',
          category: '值无效',
          publishedOn: '值无效',
          cover: '值无效',
        },
      },
    );
    assert.deepEqual(readProducts({ title: '  Book  ' }), {
      title: 'Book',
      category: 'book',
      publishedOn: '',
      cover: '',
    });
    assert.throws(() => readProducts([]), {
      status: 400,
      code: 'VALIDATION_FAILED',
      safeMessage: '请求内容无效',
    });
    const { readProjects } = await import(join(back, 'dist/modules/projects/projects.types.js'));
    assert.throws(() => readProjects({ code: '', name: 42, budget: Infinity, enabled: 'false' }), {
      fieldErrors: { code: '值无效', name: '值无效', budget: '值无效', enabled: '值无效' },
    });
    if (process.env.SCAFFOLD_TEST_POSTGRES === '1') {
      cpSync(join(root, 'scripts/fixtures/scoped-module.mjs'), join(back, 'scoped-module.mjs'));
      const productsMigration = readdirSync(join(back, 'src/database/migrations')).find((file) =>
        file.endsWith('-CreateProductsTable.ts'),
      );
      command(back, process.execPath, [
        'scoped-module.mjs',
        migration.replace(/\.ts$/, '.js'),
        productsMigration.replace(/\.ts$/, '.js'),
      ]);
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
    // AI modified: run the generated page in the same initialized checkout we compiled.
    command(front, 'pnpm', [
      'exec',
      'vp',
      'fmt',
      '--check',
      'index.html',
      'src/api/products',
      'src/pages/catalog/products',
      'src/mocks/generated/products.ts',
      'tests/e2e/generated-products.spec.ts',
    ]);
    command(front, 'pnpm', ['run', 'build']);
    command(front, process.execPath, ['scripts/check-production.mjs']);
    if (process.env.SCAFFOLD_TEST_BROWSER === '1') {
      command(front, 'pnpm', [
        'exec',
        'playwright',
        'test',
        '--project=development',
        'generated-products.spec.ts',
        '--workers=1',
      ]);
    }
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
