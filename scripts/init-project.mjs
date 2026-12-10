import { existsSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { ProjectChanges, applyChanges } from './project-changes.mjs';

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    name: { type: 'string' },
    brand: { type: 'string' },
    edition: { type: 'string' },
    'db-name': { type: 'string' },
    port: { type: 'string' },
    backend: { type: 'string' },
    apply: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
  },
});
const { name, brand, edition, port } = values;
const dbName = values['db-name'];
if (values.apply && values['dry-run']) throw Error('Choose --apply or --dry-run');
if (!name || name.length > 100 || !/^[a-z][a-z0-9-]*$/.test(name))
  throw Error('Use --name with a lowercase project name');
for (const [label, text, max] of [
  ['brand', brand, 64],
  ['edition', edition, 24],
]) {
  if (
    text !== undefined &&
    (!text.trim() ||
      text !== text.trim() ||
      text.length > max ||
      [...text].some((c) => c.charCodeAt(0) < 32))
  )
    throw Error('Invalid --' + label);
}
if (dbName !== undefined && !/^[a-z_][a-z0-9_]{0,62}$/.test(dbName))
  throw Error('Invalid --db-name');
if (port !== undefined && (!/^[1-9][0-9]{0,4}$/.test(port) || Number(port) > 65535))
  throw Error('Invalid --port');
const frontend = new ProjectChanges(process.cwd());
const backendPath = resolve(values.backend ?? '../gnester-lite');
const backend = existsSync(backendPath) ? new ProjectChanges(backendPath) : undefined;
if (!backend && (values.backend || port || dbName))
  throw Error('Backend checkout required for these options; use --backend <path>');
if (backend?.root === frontend.root)
  throw Error('Select separate frontend and backend directories');

// AI modified: refuse an ambiguous template before applying any changes across the two projects.
function replaceSetting(project, file, pattern, replacement) {
  project.change(file, (source) => {
    const matches = [...source.matchAll(new RegExp(pattern.source, 'gm'))];
    if (matches.length !== 1)
      throw Error('Expected one setting in ' + file + ': ' + pattern.source);
    return source.replace(new RegExp(pattern.source, 'm'), () => replacement);
  });
}
function packageName(project, packageName) {
  project.change(
    'package.json',
    (source) => JSON.stringify({ ...JSON.parse(source), name: packageName }, null, 2) + '\n',
  );
}
packageName(frontend, name);
if (brand !== undefined || edition !== undefined) {
  // AI modified: one installation default drives the runtime, Mock, tests and initial HTML title.
  const file = 'src/config/brand-defaults.json';
  const brandDefaults = JSON.parse(frontend.read(file));
  if (brand !== undefined) brandDefaults.name = brand;
  if (edition !== undefined) brandDefaults.edition = edition;
  frontend.write(file, JSON.stringify(brandDefaults, null, 2) + '\n');
  const title = [brandDefaults.name, brandDefaults.edition]
    .join(' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  replaceSetting(frontend, 'index.html', /<title>[^<]*<\/title>/, '<title>' + title + '</title>');
}
if (backend) {
  if (existsSync(resolve(backend.root, 'src/modules/settings/settings.types.ts'))) {
    for (const [key, text] of [
      ['siteName', brand],
      ['siteEdition', edition],
    ]) {
      if (text === undefined) continue;
      const literal = JSON.stringify(text);
      const setting =
        text.split("'").length > text.split('"').length
          ? literal
          : "'" + literal.slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'") + "'";
      replaceSetting(
        backend,
        'src/modules/settings/settings.types.ts',
        new RegExp('^  ' + key + ': .+,$'),
        '  ' + key + ': ' + setting + ',',
      );
    }
  }
  packageName(backend, name + '-server');
  for (const [file, suffix] of [
    ['compose.yaml', ''],
    ['compose.prod.yaml', '-prod'],
  ])
    replaceSetting(backend, file, /^name: .+$/, "name: '" + name + suffix + "'");
  // AI modified: Compose resolves build contexts relative to the backend checkout, including custom directory names.
  const relativeFront = relative(backend.root, frontend.root).split(sep).join('/');
  const context = (
    relativeFront.startsWith('../') || relativeFront === '..' ? relativeFront : './' + relativeFront
  ).replaceAll('$', () => '$$');
  const quotedContext =
    /[\r\n\t]/.test(context) || context.split("'").length > context.split('"').length
      ? JSON.stringify(context)
      : "'" + context.replaceAll("'", "''") + "'";
  replaceSetting(
    backend,
    'compose.prod.yaml',
    /^  frontend:\n    build:\n      context: .+$/,
    '  frontend:\n    build:\n      context: ' + quotedContext,
  );
  if (dbName) {
    replaceSetting(backend, 'config/default.yaml', /^  name: .+$/, "  name: '" + dbName + "'");
    replaceSetting(backend, '.env.example', /^DATABASE_NAME=.+$/, 'DATABASE_NAME=' + dbName);
  }
  if (port) {
    replaceSetting(
      backend,
      'config/default.yaml',
      /^  port: \d+\n(?=database:)/,
      '  port: ' + port + '\n',
    );
    replaceSetting(backend, '.env.example', /^PORT=\d+$/, 'PORT=' + port);
    replaceSetting(
      frontend,
      'vite.config.ts',
      /http:\/\/127\.0\.0\.1:\d+(?=';)/,
      'http://127.0.0.1:' + port,
    );
  }
}
applyChanges(backend ? [frontend, backend] : [frontend], !!values.apply);
