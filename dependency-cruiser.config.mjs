/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  // AI modified: enforce architectural directions on resolved imports, including type-only edges.
  forbidden: [
    // AI modified: only the development bootstrap can reference the MSW virtual entry.
    {
      name: 'mock-virtual-entry-only',
      severity: 'error',
      from: { pathNot: '^src/mocks/browser\\.ts$' },
      to: { path: '^virtual:msw$' },
    },
    {
      name: 'no-unresolved',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true, pathNot: '^virtual:msw$' },
    },
    {
      name: 'api-only-transport-and-contracts',
      severity: 'error',
      from: { path: '^src/api/' },
      to: { path: '^src/', pathNot: '^src/(api|http|types)/' },
    },
    // AI modified: shared type declarations cannot pull implementation code into consumers.
    {
      name: 'types-pure',
      severity: 'error',
      from: { path: '^src/types/' },
      to: { pathNot: '^src/types/' },
    },
    {
      name: 'locales-pure',
      severity: 'error',
      from: { path: '^src/locales/' },
      to: {
        path: '^src/',
        pathNot: '^src/locales/',
      },
    },
    {
      name: 'shared-not-business',
      severity: 'error',
      from: { path: '^src/(components|composables|query|config|types|styles|utils)/' },
      to: { path: '^src/(api|pages|layouts|router|auth|features)/' },
    },
    {
      name: 'transport-not-navigation',
      severity: 'error',
      from: { path: '^src/http/' },
      to: { path: '^src/(router|pages|components|layouts|auth)/' },
    },
    {
      name: 'ui-not-higher-components',
      severity: 'error',
      from: { path: '^src/components/ui/' },
      to: { path: '^src/components/', pathNot: '^src/components/ui/' },
    },
    {
      name: 'utils-pure',
      severity: 'error',
      from: { path: '^src/utils/', pathNot: '\\.test\\.ts$' },
      to: { pathNot: '^src/(utils|types)/' },
    },
    {
      name: 'features-not-pages-or-layouts',
      severity: 'error',
      from: { path: '^src/features/' },
      to: { path: '^src/(pages|layouts)/' },
    },
    {
      name: 'feature-private',
      severity: 'error',
      from: { path: '^src/features/([^/]+)/' },
      to: { path: '^src/features/', pathNot: '^src/features/$1/' },
    },
    // AI modified: top-level pages such as profile own private components too.
    {
      name: 'top-level-page-private',
      severity: 'error',
      from: { path: '^src/pages/([^/]+)/[^/]+$' },
      to: { path: '^src/pages/', pathNot: '^src/pages/$1/' },
    },
    {
      name: 'page-private',
      severity: 'error',
      from: { path: '^src/pages/([^/]+/[^/]+)/' },
      to: { path: '^src/pages/', pathNot: '^src/pages/$1/' },
    },
    {
      name: 'application-not-tests',
      severity: 'error',
      from: { path: '^src/', pathNot: '\\.test\\.ts$' },
      to: { path: '(^|/)tests/|\\.test\\.ts$' },
    },
    {
      // AI modified: mocks have two explicit dev-only import points; shared code cannot use them.
      name: 'mock-entry-only',
      severity: 'error',
      from: { pathNot: '^src/(mocks/|main\\.ts$|pages/system/contacts/ContactsPage\\.vue$)' },
      to: { path: '^src/mocks/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      extensions: ['.ts', '.tsx', '.vue', '.js', '.json', '.css'],
      conditionNames: ['import', 'types', 'default'],
    },
  },
};
