import { readFileSync } from 'node:fs';
import manifest from './package.json' with { type: 'json' };
import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite-plus';
import { loadEnv } from 'vite';
import { msw } from 'msw/vite';

// AI modified: publish only display metadata and resolve declared versions from the workspace catalog.
function projectAboutInfo() {
  const workspace = readFileSync(new URL('./pnpm-workspace.yaml', import.meta.url), 'utf8');
  const catalogBlock = workspace.split(/^catalog:\s*$\n/m)[1]?.split(/\n(?=[^\s#])/)[0] ?? '';
  const catalog = new Map<string, string>();
  for (const line of catalogBlock.split('\n')) {
    const entry = /^\s+['"]?([^'":\s]+)['"]?:\s+(.+?)\s*$/.exec(line);
    if (!entry) continue;
    const [, name, declared] = entry;
    const version = declared!.replace(/\s+#.*$/, '').replace(/^(['"])(.*)\1$/, '$2');
    catalog.set(name!, version);
  }
  function declaredVersions(packages: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(packages).map(([name, specifier]) => {
        const version = specifier === 'catalog:' ? catalog.get(name) : specifier;
        if (!version) throw new Error('Missing workspace catalog version for ' + name);
        return [name, version];
      }),
    );
  }
  return {
    version: manifest.version,
    name: manifest.name,
    license: manifest.license,
    homepage: manifest.homepage,
    repositoryUrl: manifest.repository.url.replace(/^git\+/, '').replace(/\.git$/, ''),
    nodeEngine: manifest.engines.node,
    buildTime: new Date().toISOString(),
    dependencies: declaredVersions(manifest.dependencies),
    devDependencies: declaredVersions(manifest.devDependencies),
  };
}

const mockUnavailableResponse = JSON.stringify({
  code: 'MOCK_WORKER_UNAVAILABLE',
  message: '预览服务暂时不可用，请重试。',
});

// AI modified: an inactive mock worker must return a recoverable API error instead of Vite's HTML fallback.
const mockApiFallback: Plugin = {
  name: 'mock-api-fallback',
  generateBundle() {
    // AI modified: Vercel serves the same recovery response until the demo worker takes control.
    this.emitFile({
      type: 'asset',
      fileName: 'mock-unavailable.json',
      source: mockUnavailableResponse,
    });
  },
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (!request.url?.startsWith('/_mock/') && !request.url?.startsWith('/api/')) return next();
      response.writeHead(503, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(mockUnavailableResponse);
    });
  },
};

export default defineConfig(({ mode, command, isPreview }) => {
  // Use the same mode-specific .env files and shell overrides as the client.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // AI modified: the standalone demo always uses its bundled worker, including when built on a real-API host.
  const buildId = crypto.randomUUID();
  const isMockDemo = mode === 'mock-demo';
  const useRealApi = !isMockDemo && env.VITE_API_MODE === 'real';
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:3000';
  return {
    // AI modified: browser tests keep their dependency cache separate from an active dev server.
    build: {
      manifest: true,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              // AI modified: keep shared Vue, router and i18n code together as optional tool entry points are added.
              {
                name: 'vue-runtime',
                test: /node_modules\/(?:vue|@vue\/[^/]+|vue-router|vue-i18n|@intlify\/[^/]+)\//,
                includeDependenciesRecursively: false,
              },
            ],
          },
        },
      },
    },
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_ABOUT_INFO__: JSON.stringify(projectAboutInfo()),
    },
    cacheDir: `node_modules/.vite-${process.env.GVUETER_E2E ? 'e2e-' : ''}${mode}`,
    server: useRealApi
      ? {
          proxy: {
            // AI modified: preserve browser Host header so gnester-lite same-origin CSRF checks pass in dev.
            '/api': { target: apiTarget, changeOrigin: false },
          },
        }
      : undefined,
    optimizeDeps: {
      entries: ['index.html'],
      // AI modified: prebundle shared UI dependencies to keep a single Vue runtime during development.
      include: [
        'vue',
        'vue-i18n',
        'reka-ui',
        '@lucide/vue',
        '@vueuse/core',
        '@unovis/vue/containers/xy-container',
        '@unovis/vue/components/line',
        '@unovis/vue/components/area',
        '@unovis/vue/components/grouped-bar',
        '@unovis/vue/components/stacked-bar',
        '@unovis/vue/components/axis',
        '@unovis/vue/components/crosshair',
        '@unovis/vue/components/tooltip',
        '@unovis/vue/containers/single-container',
        '@unovis/vue/components/donut',
        'read-excel-file/browser',
        'write-excel-file/browser',
      ],
    },
    plugins: [
      {
        name: 'release-version',
        apply: 'build',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({ version: buildId }),
          });
        },
      },
      ...(isMockDemo || (command === 'serve' && !isPreview && !useRealApi)
        ? [msw({ mode: 'worker-only' }), mockApiFallback]
        : []),
      {
        name: 'production-mock-isolation',
        apply: (_, environment) => environment.command === 'build' && !isMockDemo,
        generateBundle() {
          // AI modified: verify module ownership, including code whose strings would be minified away.
          for (const id of this.getModuleIds()) {
            if (
              id.includes('/src/mocks/') ||
              /[/]node_modules[/].*(msw|mockServiceWorker)/.test(id)
            ) {
              this.error(`Development-only module in production: ${id}`);
            }
          }
        },
      },
      // AI modified: Vue APIs and components are imported in source; no import-injection plugins.
      vue(),
      tailwindcss(),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    fmt: {
      singleQuote: true,
      ignorePatterns: [
        'docs/**',
        'pnpm-lock.yaml',
        'dist/**',
        'test-results/**',
        'playwright-report/**',
      ],
    },
    lint: {
      plugins: ['typescript', 'unicorn', 'oxc'],
      categories: { correctness: 'error' },
      rules: {
        'no-debugger': 'error',
        'no-var': 'error',
        'prefer-const': 'error',
        eqeqeq: ['error', 'always', { null: 'ignore' }],
        'typescript/no-explicit-any': 'error',
        'no-console': ['error', { allow: ['warn', 'error'] }],
      },
      overrides: [
        {
          files: ['scripts/**'],
          rules: { 'no-console': ['error', { allow: ['log', 'warn', 'error'] }] },
        },
      ],
      // AI modified: vue-tsc owns SFC types; lint never loads an ESLint compatibility plugin.
      options: { typeAware: false, typeCheck: false },
      ignorePatterns: ['dist/**', 'test-results/**', 'playwright-report/**'],
    },
    test: {
      environment: 'happy-dom',
      setupFiles: ['./src/locales/test-setup.ts'],
      include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    },
  };
});
