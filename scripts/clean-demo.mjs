import { parseArgs } from 'node:util';
import { ProjectChanges, applyChanges } from './project-changes.mjs';
const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
    'keep-contacts': { type: 'boolean' },
  },
});
if (values.apply && values['dry-run']) throw Error('Choose --apply or --dry-run');
const project = new ProjectChanges(process.cwd());
const pages = [
  'forms',
  'extended-forms',
  'complex-forms',
  'tables',
  'tree-table',
  'grouped-table',
  'fixed-table',
  'expandable-table',
  'charts',
  'detail',
];
const names = new Set(pages);
const dropContacts = !values['keep-contacts'];
// AI modified: enumerate the shipped examples so user-generated modules in the same group survive.
for (const dir of ['forms', 'tables', 'charts', 'detail'])
  project.remove('src/pages/components/' + dir);
const demoSpecs = ['forms', 'table-basic', 'table-structures', 'detail'];
if (dropContacts) {
  for (const dir of [
    'src/pages/system/contacts',
    'src/api/contacts',
    'src/mocks/contacts',
    'tests/fixtures/contacts.html',
    'tests/fixtures/contacts.ts',
  ])
    project.remove(dir);
  demoSpecs.push('contacts');
  project.change('src/mocks/browser.ts', (s) =>
    s.replace(/^.*await import\('\.\/contacts\/handlers'\);\n/m, '').replace(', ...handlers]', ']'),
  );
  project.change('dependency-cruiser.config.mjs', (s) =>
    s.replace('|pages/system/contacts/ContactsPage\\\\.vue$', ''),
  );
}
for (const name of demoSpecs) project.remove('tests/e2e/' + name + '.spec.ts');
project.change('playwright.config.ts', (s) =>
  s
    .split('\n')
    .filter((line) => !demoSpecs.some((n) => line.trim() === "'" + n + ".spec.ts',"))
    .join('\n'),
);
project.change('src/router/page-meta.ts', (s) =>
  s.replace(/^  \{\n    path: '\/components\/([^']+)',[\s\S]*?^  \},\n/gm, (block, name) =>
    names.has(name) ? '' : block,
  ),
);
project.change('src/router/routes.ts', (s) =>
  s
    .split('\n')
    .filter(
      (line) =>
        !pages.some(
          (n) =>
            line.includes("import('../pages/components/") &&
            line.trim().startsWith((n.includes('-') ? "'" + n + "'" : n) + ':'),
        ),
    )
    .join('\n'),
);
project.change('src/pages/home/HomePage.vue', (s) =>
  s
    .replace(/^  \{\n    to: '\/components\/([^']+)',[\s\S]*?^  \},\n/gm, (block, name) =>
      names.has(name) ? '' : block,
    )
    .replace("['charts', 'settings'", "['settings'"),
);
for (const lang of ['zh-CN', 'en-US']) {
  project.change('src/locales/' + lang + '/pages-demo.ts', (source) => {
    for (const group of [...(dropContacts ? ['contacts'] : []), 'tables', 'forms'])
      source = source.replace(new RegExp('^  ' + group + ': \\{\\n[\\s\\S]*?^  \\},\\n', 'm'), '');
    return source;
  });
  project.change('src/locales/' + lang + '/pages-system.ts', (source) =>
    source
      .split('\n')
      .filter(
        (line) => !/^      (formsDesc|extendedFormsDesc|tablesDesc|complexFormsDesc):/.test(line),
      )
      .join('\n'),
  );
}
project.change('tests/e2e/dashboard-import.spec.ts', (s) => {
  const start = s.indexOf("test('dashboard range"),
    end = s.indexOf('for (const entity');
  return start < 0 || end < 0
    ? s
    : s.slice(0, start).replace(/^import writeWorkbook .*?;\n/m, '') + s.slice(end);
});
applyChanges([project], Boolean(values.apply));
