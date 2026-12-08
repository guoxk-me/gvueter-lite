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
  'result-success',
  'result-fail',
  'exception-403',
  'exception-404',
  'exception-500',
];
const names = new Set(pages);
const dropContacts = !values['keep-contacts'];
// AI modified: only remove shipped files so downstream pages in these directories survive.
const exampleFiles = [
  'src/pages/examples/result/ResultSuccessPage.vue',
  'src/pages/examples/result/ResultFailPage.vue',
  'src/pages/components/forms/ComplexFormsPage.vue',
  'src/pages/components/forms/BookingWizard.vue',
  'src/pages/components/forms/ExtendedFormsPage.vue',
  'src/pages/components/forms/FormsPage.vue',
  'src/pages/components/tables/BasicTablePage.vue',
  'src/pages/components/tables/ExpandableTablePage.vue',
  'src/pages/components/tables/FixedTablePage.vue',
  'src/pages/components/tables/GroupedHeadersPage.vue',
  'src/pages/components/tables/OrderDetails.vue',
  'src/pages/components/tables/TreeTablePage.vue',
  'src/pages/components/tables/project-import.ts',
  'src/pages/components/tables/project-query.ts',
  'src/pages/components/tables/structure-example.css',
  'src/pages/components/tables/structure-query.test.ts',
  'src/pages/components/tables/structure-query.ts',
  'src/pages/components/tables/use-order-labels.ts',
  'src/pages/components/charts/ChartsPage.vue',
  'src/pages/components/detail/DetailExamplePage.vue',
];
for (const file of exampleFiles) project.remove(file);
const demoSpecs = ['forms', 'table-basic', 'table-structures', 'detail'];
if (dropContacts) {
  for (const file of [
    'src/pages/system/contacts/ContactsPage.vue',
    'src/pages/system/contacts/contacts-page.test.ts',
    'src/pages/system/contacts/queries.ts',
    'src/api/contacts/contracts.ts',
    'src/api/contacts/index.ts',
    'src/mocks/contacts/ContactMockControls.vue',
    'src/mocks/contacts/contracts.ts',
    'src/mocks/contacts/controls.ts',
    'src/mocks/contacts/handlers.ts',
    'src/mocks/contacts/mock-store.ts',
    'tests/fixtures/contacts.html',
    'tests/fixtures/contacts.ts',
  ])
    project.remove(file);
  demoSpecs.push('contacts');
  project.change('src/mocks/browser.ts', (s) =>
    s
      .replace("import { handlers } from './contacts/handlers';\n", '')
      .replace(', ...handlers)', ')'),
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
  // AI modified: remove only shipped example records, including previews that share a fallback component.
  s.replace(
    /^  \{\n    path: '\/(?:components|examples)\/[^']+',\n    name: '([^']+)',[\s\S]*?^  \},\n/gm,
    (block, name) => (names.has(name) ? '' : block),
  ),
);
project.change('src/router/routes.ts', (s) =>
  s
    .split('\n')
    .filter(
      (line) =>
        !pages.some((n) => line.trim().startsWith((n.includes('-') ? "'" + n + "'" : n) + ':')),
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
    for (const group of [...(dropContacts ? ['contacts'] : []), 'tables', 'forms', 'result'])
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
