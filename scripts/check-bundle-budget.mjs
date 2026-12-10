import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const directory = process.argv[2] ?? 'dist';
const html = readFileSync(join(directory, 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(join(directory, '.vite/manifest.json'), 'utf8'));
const initial = new Set(
  Array.from(
    html.matchAll(/(?:src|href)="[^"]*?(assets\/[^"]+\.(?:js|css))"/g),
    (match) => match[1],
  ),
);
if (![...initial].some((file) => file.endsWith('.js'))) throw Error('Missing HTML entry scripts');

// AI modified: the shell and active page are dynamic entry points. Include their static imports once.
function measure(label, entries, limitKiB) {
  const files = new Set(initial);
  const visited = new Set();
  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) throw Error('Missing bundle manifest entry: ' + key);
    files.add(chunk.file);
    for (const stylesheet of chunk.css ?? []) files.add(stylesheet);
    for (const dependency of chunk.imports ?? []) visit(dependency);
  }
  for (const key of ['index.html', 'src/App.vue', ...entries]) visit(key);
  let js = 0;
  let css = 0;
  for (const path of files) {
    const size = gzipSync(readFileSync(join(directory, path))).length;
    if (path.endsWith('.js')) js += size;
    else if (path.endsWith('.css')) css += size;
  }
  console.log(
    label +
      ' gzip: JS ' +
      (js / 1024).toFixed(1) +
      ' KiB / ' +
      limitKiB +
      ', CSS ' +
      (css / 1024).toFixed(1) +
      ' KiB / 24',
  );
  if (js > limitKiB * 1024 || css > 24 * 1024) process.exitCode = 1;
}
for (const locale of ['zh-CN', 'en-US']) {
  const messages = 'src/locales/' + locale + '.ts';
  measure('Login ' + locale, [messages, 'src/pages/auth/login/LoginPage.vue'], 235);
  measure(
    'Home ' + locale,
    [messages, 'src/layouts/AdminLayout.vue', 'src/pages/home/HomePage.vue'],
    280,
  );
}
