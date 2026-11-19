import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import AutoImport from 'unplugin-auto-import/vite';
import Components from 'unplugin-vue-components/vite';
import { defineConfig, type Plugin } from 'vite-plus';
import { msw } from 'msw/vite';
import { discoverPublicComponents } from './scripts/component-auto-imports.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicComponents = discoverPublicComponents(root);
const componentImports = new Map(publicComponents.map((component) => [component.name, component]));

// AI modified: an inactive mock worker must return a recoverable API error instead of Vite's HTML fallback.
const mockApiFallback: Plugin = {
  name: 'mock-api-fallback',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (!request.url?.startsWith('/_mock/')) return next();
      response.writeHead(503, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(
        JSON.stringify({
          code: 'MOCK_WORKER_UNAVAILABLE',
          message: '预览服务暂时不可用，请重试。',
        }),
      );
    });
  },
};

export default defineConfig(({ mode, command, isPreview }) => ({
  // AI modified: browser tests keep their dependency cache separate from an active dev server.
  cacheDir: `node_modules/.vite-${process.env.GVUETER_E2E ? 'e2e-' : ''}${mode}`,
  optimizeDeps: {
    entries: ['index.html'],
    // AI modified: auto-imported UI is discovered after scanning; prebundle its shared Vue runtime up front.
    include: ['vue', 'reka-ui', '@lucide/vue', '@vueuse/core'],
  },
  plugins: [
    // AI modified: normal development uses mocks; production never installs interception.
    ...(command === 'serve' && !isPreview ? [msw(), mockApiFallback] : []),
    {
      name: 'production-mock-isolation',
      apply: 'build',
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
    vue(),
    tailwindcss(),
    AutoImport({
      // AI modified: use the maintained Vue preset; business modules are never scanned.
      imports: ['vue'],
      dts: 'src/types/auto-imports.d.ts',
    }),
    Components({
      // AI modified: public entry exports drive both runtime imports and clean-install types.
      dirs: [],
      resolvers: [(name) => componentImports.get(name)],
      types: publicComponents.map(({ name, from }) => ({ from, names: [name] })),
      syncMode: 'overwrite',
      dts: 'src/types/components.d.ts',
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  fmt: {
    singleQuote: true,
    ignorePatterns: [
      'docs/**',
      'pnpm-lock.yaml',
      'dist/**',
      'src/types/*.d.ts',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc'],
    categories: { correctness: 'error' },
    rules: { 'no-debugger': 'error', 'typescript/no-explicit-any': 'error' },
    // AI modified: vue-tsc owns SFC types; lint never loads an ESLint compatibility plugin.
    options: { typeAware: false, typeCheck: false },
    ignorePatterns: ['src/types/*.d.ts', 'dist/**', 'test-results/**', 'playwright-report/**'],
  },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
}));
