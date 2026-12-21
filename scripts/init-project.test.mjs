import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = fileURLToPath(new URL('../../gnester-lite/', import.meta.url));
const backendRequire = createRequire(join(backend, 'package.json'));
const { parse } = backendRequire('yaml');
const prettier = backendRequire('prettier');

test('initialization previews both repos, validates inputs, and applies repeatably', async () => {
  const root = mkdtempSync(join(tmpdir(), 'init-admin-'));
  const front = join(root, 'dash # ui'),
    back = join(root, 'gnester-lite');
  const read = (dir, file) => readFileSync(join(dir, file), 'utf8');
  const run = (...args) =>
    execFileSync(
      process.execPath,
      [join(frontend, 'scripts/init-project.mjs'), '--name', 'qa-admin', ...args],
      { cwd: front, encoding: 'utf8', stdio: 'pipe' },
    );
  try {
    for (const [source, dir, files] of [
      [
        frontend,
        front,
        ['package.json', 'src/config/brand-defaults.json', 'index.html', 'vite.config.ts'],
      ],
      [
        backend,
        back,
        [
          'package.json',
          'config/default.yaml',
          '.env.example',
          'compose.yaml',
          'compose.prod.yaml',
          'src/modules/settings/settings.types.ts',
        ],
      ],
    ])
      for (const file of files) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        cpSync(join(source, file), join(dir, file));
      }
    const options = [
      '--brand',
      'QA & Ops',
      '--edition',
      'Pro',
      '--db-name',
      'qa_admin',
      '--port',
      '3100',
    ];
    const before = read(front, 'package.json');
    assert.match(run(...options), /index.html/);
    assert.throws(() => run('--port', '0', '--apply'));
    assert.equal(read(front, 'package.json'), before);
    run(...options, '--apply');
    assert.equal(JSON.parse(read(front, 'package.json')).name, 'qa-admin');
    assert.equal(JSON.parse(read(back, 'package.json')).name, 'qa-admin-server');
    assert.equal(parse(read(back, 'config/default.yaml')).database.name, 'qa_admin');
    assert.equal(parse(read(back, 'config/default.yaml')).http.port, 3100);
    assert.equal(parse(read(back, 'compose.yaml')).name, 'qa-admin');
    assert.equal(parse(read(back, 'compose.prod.yaml')).name, 'qa-admin-prod');
    assert.equal(
      parse(read(back, 'compose.prod.yaml')).services.frontend.build.context,
      '../dash # ui',
    );
    for (const file of [
      'compose.yaml',
      'compose.prod.yaml',
      'config/default.yaml',
      'src/modules/settings/settings.types.ts',
    ]) {
      const filepath = join(backend, file);
      assert.ok(
        await prettier.check(read(back, file), {
          ...(await prettier.resolveConfig(filepath)),
          filepath,
        }),
        file,
      );
    }
    assert.match(read(back, '.env.example'), /^PORT=3100$/m);
    assert.match(read(front, 'vite.config.ts'), /127\.0\.0\.1:3100/);
    assert.match(read(front, 'index.html'), /<title>QA &amp; Ops Pro<\/title>/);
    assert.equal(run(...options, '--apply'), '');
    // AI modified: both modes should be reversible and an invalid value must never reach the build.
    assert.throws(() => run('--ai', 'sometimes', '--apply'), /Invalid --ai/);
    for (const mode of ['true', 'false', 'auto']) {
      run('--ai', mode, '--apply');
      assert.ok(read(front, 'vite.config.ts').includes("const aiDefault = '" + mode + "';"));
    }
    run('--edition', 'Community', '--apply');
    assert.match(read(front, 'index.html'), /<title>QA &amp; Ops Community<\/title>/);
    // AI modified: a valid package name can also be a reserved YAML scalar.
    run('--name', 'true', '--apply');
    assert.equal(parse(read(back, 'compose.yaml')).name, 'true');
    run('--brand', 'QA \\ "Tools"', '--apply');
    run('--edition', 'Lite', '--apply');
    assert.ok(read(front, 'index.html').includes('<title>QA \\ "Tools" Lite</title>'));
    // AI modified: a custom backend can be nested, and Compose resolves from that directory.
    mkdirSync(join(root, 'services'));
    const api = join(root, 'services/api');
    renameSync(back, api);
    run('--backend', '../services/api', '--apply');
    assert.equal(
      parse(read(api, 'compose.prod.yaml')).services.frontend.build.context,
      '../../dash # ui',
    );
    assert.equal(run('--backend', '../services/api', '--apply'), '');
    // AI modified: backend extension presets remain repeatable and Prettier-clean across forms.
    assert.throws(() => run('--backend', '../services/api', '--extensions', 'unknown', '--apply'));
    assert.throws(() => run('--frontend-only', '--extensions', 'none', '--apply'));
    for (const [flag, expected] of [
      ['none', []],
      ['dicts,jobs', ['dicts', 'jobs']],
      ['all', 'all'],
    ]) {
      run('--backend', '../services/api', '--extensions', flag, '--apply');
      assert.deepEqual(parse(read(api, 'config/default.yaml')).extensions, expected);
      const filepath = join(backend, 'config/default.yaml');
      assert.ok(
        await prettier.check(read(api, 'config/default.yaml'), {
          ...(await prettier.resolveConfig(filepath)),
          filepath,
        }),
        'config/default.yaml (' + flag + ')',
      );
    }
    // AI modified: running from an uninstalled copy still updates index.html without vite-plus.
    const uninstalled = join(root, 'uninstalled');
    for (const file of [
      'package.json',
      'src/config/brand-defaults.json',
      'index.html',
      'vite.config.ts',
      'scripts/init-project.mjs',
      'scripts/project-changes.mjs',
    ]) {
      mkdirSync(dirname(join(uninstalled, file)), { recursive: true });
      cpSync(join(frontend, file), join(uninstalled, file));
    }
    execFileSync(
      process.execPath,
      [
        join(uninstalled, 'scripts/init-project.mjs'),
        '--name',
        'standalone-lite',
        '--brand',
        'Standalone',
        '--locale',
        'en-US',
        '--frontend-only',
        '--apply',
      ],
      { cwd: uninstalled, encoding: 'utf8', stdio: 'pipe' },
    );
    assert.match(read(uninstalled, 'index.html'), /<title>Standalone Lite<\/title>/);
    assert.match(read(uninstalled, 'index.html'), /data-default-locale="en-US"/);
    // AI modified: preview must not install assets or change the current checkout.
    const brandFlags = [
      '--frontend-only',
      '--logo',
      join(frontend, 'public/logo.svg'),
      '--theme',
      'dark',
      '--locale',
      'en-US',
      '--api-target',
      'https://api.example.org',
      '--description',
      'A & "B"',
    ];
    const priorHtml = read(front, 'index.html');
    const preview = execFileSync(
      process.execPath,
      [join(frontend, 'scripts/init-project.mjs'), '--interactive', '--frontend-only', '--dry-run'],
      {
        cwd: front,
        encoding: 'utf8',
        input:
          'sample-admin\nSample\n\nSample description\n\nen-US\ndark\nhttps://api.example.org\n\n',
      },
    );
    assert.match(preview, /"theme": "dark"/);
    assert.match(preview, /"locale": "en-US"/);
    assert.match(preview, /"site": "Sample/);
    assert.match(run(...brandFlags, '--dry-run'), /"favicon": true/);
    assert.equal(read(front, 'index.html'), priorHtml);
    for (const [option, invalid] of [
      ['--theme', 'invalid'],
      ['--locale', 'fr'],
      ['--api-target', 'https://u:p@example.org'],
      ['--logo', join(front, 'index.html')],
    ])
      assert.throws(() => run('--frontend-only', option, invalid, '--apply'));
    assert.equal(read(front, 'index.html'), priorHtml);
    run(...brandFlags, '--apply');
    assert.equal(read(front, 'public/logo.svg'), read(frontend, 'public/logo.svg'));
    assert.match(read(front, 'index.html'), /data-default-locale="en-US"/);
    assert.match(read(front, 'index.html'), /data-default-theme="dark"/);
    assert.match(read(front, 'index.html'), /content=(?:'A &amp; "B"'|"A &amp; &quot;B&quot;")/);
    assert.match(read(front, 'vite.config.ts'), /https:\/\/api.example.org/);
    assert.equal(run(...brandFlags, '--apply'), '');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
