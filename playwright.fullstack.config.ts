import { defineConfig, devices } from '@playwright/test';

const backend = process.env.FULLSTACK_RUNTIME;
const webPort = process.env.FULLSTACK_WEB_PORT;
if (!backend || !webPort || !process.env.FULLSTACK_TEMP_PASSWORD) {
  throw new Error('Use pnpm run test:e2e:fullstack to provision an isolated database.');
}
const baseURL = 'http://127.0.0.1:' + webPort;
const api = 'http://127.0.0.1:' + process.env.PORT;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'fullstack-smoke.spec.ts',
  outputDir: 'test-results/fullstack',
  timeout: 90_000,
  workers: 1,
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHANNEL,
    baseURL,
    locale: 'zh-CN',
  },
  // AI modified: the real API and its Vue proxy have their own ports and never reuse a running application.
  webServer: [
    {
      cwd: backend,
      command: 'node dist/main.js',
      env: { NODE_ENV: 'production' },
      url: api + '/health/ready',
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10000 },
    },
    {
      command: 'vp run dev --mode fullstack --host 127.0.0.1 --strictPort --port ' + webPort,
      env: { GVUETER_E2E: '1', VITE_API_MODE: 'real', VITE_API_TARGET: api },
      url: baseURL,
    },
  ],
});
