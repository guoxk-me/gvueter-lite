import { createInterface } from 'node:readline/promises';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { ProjectChanges, applyChanges } from './project-changes.mjs';

const standardBackendExtensions = [
  'departments',
  'tasks',
  'dicts',
  'notifications',
  'dashboard',
  'jobs',
  'system-monitor',
  'file-management',
  'imports',
];
const supportedBackendExtensions = new Set([...standardBackendExtensions, 'ai']);

function formatBackendExtensions(value) {
  const trimmed = value.trim();
  if (trimmed === 'all') return 'extensions: all';
  if (trimmed === 'none') return 'extensions: []';
  const rawNames = trimmed.split(',').map((item) => item.trim());
  if (!rawNames.length || rawNames.some((item) => !item)) throw Error('Invalid --extensions');
  const expanded = rawNames.flatMap((item) =>
    item === 'all' ? standardBackendExtensions : [item],
  );
  const seen = new Set();
  for (const item of expanded) {
    if (!supportedBackendExtensions.has(item) || seen.has(item))
      throw Error('Invalid --extensions');
    seen.add(item);
  }
  return 'extensions:\n' + expanded.map((item) => '  - ' + item).join('\n');
}

async function formatHtmlIfAvailable(source) {
  let format;
  try {
    ({ format } = await import('vite-plus/fmt'));
  } catch (error) {
    // AI modified: allow scaffolding with --no-install before dependencies are installed.
    if (error?.code === 'ERR_MODULE_NOT_FOUND' || error?.code === 'MODULE_NOT_FOUND') {
      return source;
    }
    throw error;
  }
  const { code, errors } = await format('index.html', source, { singleQuote: true });
  if (errors.length) throw Error('Cannot format index.html: ' + errors[0].message);
  return code;
}

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    interactive: { type: 'boolean' },
    report: { type: 'boolean' },
    'frontend-only': { type: 'boolean' },
    description: { type: 'string' },
    logo: { type: 'string' },
    locale: { type: 'string' },
    theme: { type: 'string' },
    ai: { type: 'string' },
    'api-target': { type: 'string' },
    name: { type: 'string' },
    brand: { type: 'string' },
    edition: { type: 'string' },
    'db-name': { type: 'string' },
    port: { type: 'string' },
    extensions: { type: 'string' },
    backend: { type: 'string' },
    apply: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
  },
});
// AI modified: interactive and scripted installs use the same validation and atomic change plan.
if (values.interactive) {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  const lines = input[Symbol.asyncIterator]();
  try {
    for (const [key, prompt] of Object.entries({
      name: 'Project name',
      brand: 'Site name',
      edition: 'Subtitle',
      description: 'Site description',
      logo: 'Logo file (SVG or PNG)',
      locale: 'Locale (zh-CN/en-US/auto)',
      theme: 'Theme (light/dark/system)',
      'api-target': 'Development API origin',
      ai: 'AI assistant (auto/true/false)',
    })) {
      if (values[key] !== undefined) continue;
      process.stdout.write(prompt + ' (Enter to keep): ');
      const answer = await lines.next();
      if (answer.done) throw Error('Initialization cancelled');
      const text = answer.value.trim();
      if (text) values[key] = text;
    }
  } finally {
    input.close();
  }
}
const { name, brand, edition, port, description, logo, locale, theme, extensions } = values;
const apiTarget = values['api-target'];
if (
  values['frontend-only'] &&
  (port || values.backend || values['db-name'] || extensions !== undefined)
)
  throw Error('--frontend-only conflicts with backend settings');
if (locale !== undefined && !['zh-CN', 'en-US', 'auto'].includes(locale))
  throw Error('Invalid --locale');
if (theme !== undefined && !['dark', 'light', 'system'].includes(theme))
  throw Error('Invalid --theme');
if (apiTarget !== undefined) {
  const url = new URL(apiTarget);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    port ||
    url.origin.includes("'")
  )
    throw Error('Use --api-target with an HTTP origin and without --port');
}
const dbName = values['db-name'];
if (values.apply && values['dry-run']) throw Error('Choose --apply or --dry-run');
if (!name || name.length > 100 || !/^[a-z][a-z0-9-]*$/.test(name))
  throw Error('Use --name with a lowercase project name');
for (const [label, text, max] of [
  ['description', description, 240],
  ['brand', brand, 64],
  ['edition', edition, 24],
]) {
  if (
    text !== undefined &&
    ((label !== 'description' && !text.trim()) ||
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
const formattedExtensions =
  extensions !== undefined ? formatBackendExtensions(extensions) : undefined;
const frontend = new ProjectChanges(process.cwd());
const backendPath = resolve(values.backend ?? '../gnester-lite');
const backend =
  !values['frontend-only'] && existsSync(backendPath) ? new ProjectChanges(backendPath) : undefined;
if (!backend && (values.backend || port || dbName || extensions !== undefined))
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
if (locale)
  replaceSetting(
    frontend,
    'index.html',
    /data-default-locale="[^"]*"/,
    'data-default-locale="' + locale + '"',
  );
if (theme)
  replaceSetting(
    frontend,
    'index.html',
    /data-default-theme="[^"]*"/,
    'data-default-theme="' + theme + '"',
  );
// AI modified: keep the same template independently buildable with or without the assistant.
if (values.ai !== undefined) {
  if (!['auto', 'true', 'false'].includes(values.ai))
    throw Error('Invalid --ai (auto, true, false)');
  replaceSetting(
    frontend,
    'vite.config.ts',
    /const aiDefault = '(?:auto|true|false)';/,
    "const aiDefault = '" + values.ai + "';",
  );
}
if (apiTarget)
  replaceSetting(
    frontend,
    'vite.config.ts',
    /const apiTarget = env\.VITE_API_TARGET \|\| '[^']+';/,
    "const apiTarget = env.VITE_API_TARGET || '" + new URL(apiTarget).origin + "';",
  );
if (
  brand !== undefined ||
  edition !== undefined ||
  description !== undefined ||
  logo !== undefined
) {
  // AI modified: one installation default drives the runtime, Mock, tests and initial HTML title.
  const file = 'src/config/brand-defaults.json';
  const brandDefaults = JSON.parse(frontend.read(file));
  if (brand !== undefined) brandDefaults.name = brand;
  if (edition !== undefined) brandDefaults.edition = edition;
  if (description !== undefined) brandDefaults.description = description;
  if (logo !== undefined) {
    const source = readFileSync(logo);
    const png = source.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
    if (!png && !/^\s*(?:<\?xml[^>]*>\s*)?<svg(?:\s|>)/i.test(source.toString('utf8')))
      throw Error('Expected an SVG or PNG logo');
    brandDefaults.logoFile = png ? 'logo.png' : 'logo.svg';
    frontend.write('public/' + brandDefaults.logoFile, source);
    replaceSetting(
      frontend,
      'index.html',
      /<link rel="icon" [^>]*>/,
      '<link rel="icon" type="' +
        (png ? 'image/png' : 'image/svg+xml') +
        '" href="%BASE_URL%' +
        brandDefaults.logoFile +
        '" />',
    );
  }
  frontend.write(file, JSON.stringify(brandDefaults, null, 2) + '\n');
  const title = [brandDefaults.name, brandDefaults.edition]
    .join(' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('%', '&#37;');
  // AI modified: remove template sharing links and encode metadata independently of the title.
  const attribute = (text) => text.replaceAll('"', '&quot;').replaceAll('%', '&#37;');
  const summary = attribute(
    brandDefaults.description
      ? brandDefaults.description
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
      : title,
  );
  replaceSetting(
    frontend,
    'index.html',
    /<meta\s+name="description"\s+content=(?:"[^"]*"|'[^']*')\s*\/>/,
    '<meta name="description" content="' + summary + '" />',
  );
  replaceSetting(
    frontend,
    'index.html',
    /<meta\s+property="og:description"\s+content=(?:"[^"]*"|'[^']*')\s*\/>/,
    '<meta property="og:description" content="' + summary + '" />',
  );
  replaceSetting(
    frontend,
    'index.html',
    /<meta\s+property="og:title"\s+content=(?:"[^"]*"|'[^']*')\s*\/>/,
    '<meta property="og:title" content="' + attribute(title) + '" />',
  );
  frontend.change('index.html', (source) =>
    source.replace(/^\s*<meta\s+property="og:(?:url|image)"\s+content="[^"]*"\s*\/>\r?\n?/gm, ''),
  );
  replaceSetting(frontend, 'index.html', /<title>[^<]*<\/title>/, '<title>' + title + '</title>');
}
if (backend) {
  if (existsSync(resolve(backend.root, 'src/modules/settings/settings.types.ts'))) {
    for (const [key, text] of [
      ['siteName', brand],
      ['siteEdition', edition],
      ['siteDescription', description],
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
  if (formattedExtensions) {
    replaceSetting(
      backend,
      'config/default.yaml',
      /^extensions:(?: [^\n]+|(?:\n  - [^\n]+)+)/,
      formattedExtensions,
    );
  }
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
      /(?<=const apiTarget = env\.VITE_API_TARGET \|\| ')https?:\/\/[^']+(?=';)/,
      'http://127.0.0.1:' + port,
    );
  }
}
// AI modified: a newly installed project must pass the same formatting gate as the template.
if (frontend.files.has('index.html')) {
  frontend.write('index.html', await formatHtmlIfAvailable(frontend.read('index.html')));
}
const html = frontend.read('index.html');
const installed = JSON.parse(frontend.read('src/config/brand-defaults.json'));
const report = {
  mode: values.apply ? 'applied' : 'preview',
  project: name,
  site: [installed.name, installed.edition].filter(Boolean).join(' '),
  description: installed.description,
  logo: installed.logoFile,
  favicon: html.includes('%BASE_URL%' + installed.logoFile),
  locale: html.match(/data-default-locale="([^"]+)"/)?.[1],
  theme: html.match(/data-default-theme="([^"]+)"/)?.[1],
  ai: frontend.read('vite.config.ts').match(/const aiDefault = '(auto|true|false)'/)?.[1],
  apiTarget: frontend.read('vite.config.ts').match(/VITE_API_TARGET \|\| '([^']+)'/)?.[1],
  backend: backend?.root ?? null,
  templateMetadata: /gvueter/i.test(html.replace(/gvueter[\w.-]*\.display-preferences\.v1/gi, '')),
  removedFiles: [...frontend.files.values()].filter((change) => change.after === null).length,
};
applyChanges(backend ? [frontend, backend] : [frontend], !!values.apply);
if (values.interactive || values.report || frontend.files.size || backend?.files.size)
  console.log(JSON.stringify(report, null, 2));
