import { test, expect } from 'vite-plus/test';
import { settingsResponseSchema, publicSettingsSchema, settingsSchema } from './contracts';

test('reading and saving an older server response preserves its exact settings contract', () => {
  const site = {
    siteName: 'Test',
    siteEdition: 'Pro',
    siteDescription: '',
    footerText: '',
    logoUrl: '',
  };
  const upload = { maxFileSizeMb: 10, allowedMimeTypes: ['text/plain'] };
  const security = {
    sessionIdleTimeoutMinutes: 480,
    rememberMeDays: 30,
    passwordMinLength: 8,
    maxLoginFailures: 5,
  };
  const legacy = { site, upload, security };
  const read = settingsResponseSchema.parse({ settings: legacy, defaults: legacy });
  read.settings.site.siteName = 'Renamed';
  expect(settingsSchema.parse(read.settings).site).toStrictEqual({ ...site, siteName: 'Renamed' });
  expect(publicSettingsSchema.parse({ ...site, upload })).toStrictEqual({ ...site, upload });
  expect(
    publicSettingsSchema.safeParse({ ...site, upload, watermarkText: 'a'.repeat(65) }).success,
  ).toBe(false);
});
