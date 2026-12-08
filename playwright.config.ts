import { defineConfig, devices } from '@playwright/test';

// AI modified: exercise both serving paths; production checks never reuse a dev server.
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: 'list',
  use: { trace: 'retain-on-failure', channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  projects: [
    {
      name: 'development',
      testMatch: [
        'foundation.spec.ts',
        // AI modified: run the schema form examples alongside the other development scenarios.
        'forms.spec.ts',
        'detail.spec.ts',
        'keep-alive-guard.spec.ts',
        'dashboard-import.spec.ts',
        'advanced-template.spec.ts',
        'i18n-theme.spec.ts',
        'table-basic.spec.ts',
        'table-structures.spec.ts',
        'login.spec.ts',
        'session.spec.ts',
        'webmcp.spec.ts',
        'system-admin.spec.ts',
        'contacts.spec.ts',
        'http.spec.ts',
      ],
      use: { ...devices['Desktop Chrome'], locale: 'zh-CN', baseURL: 'http://127.0.0.1:4173' },
    },
    {
      name: 'production',
      // Production intentionally has no authentication adapter; exercise its closed login boundary.
      testMatch: ['login.spec.ts'],
      use: { ...devices['Desktop Chrome'], locale: 'zh-CN', baseURL: 'http://127.0.0.1:4174' },
    },
  ],
  webServer: [
    {
      command:
        'GVUETER_E2E=1 VITE_CHECK_UPDATES=true vp run dev --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
    },
    {
      command: 'vp run preview --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: false,
    },
  ],
});
