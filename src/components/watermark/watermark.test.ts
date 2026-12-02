import { flushPromises, mount } from '@vue/test-utils';
import { expect, test, vi } from 'vite-plus/test';
import AppWatermark from './AppWatermark.vue';
import {
  settingsResponseSchema,
  publicSettingsSchema,
  settingsSchema,
} from '@/types/system-settings';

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

test('the watermark draws the supplied lines, repairs accidental removal and disappears when disabled', async () => {
  const fillText = vi.fn();
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillText,
  } as unknown as CanvasRenderingContext2D);
  const url = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,AA==');
  const wrapper = mount(AppWatermark, {
    props: { enabled: true, lines: ['Demo (demo)', 'Internal'] },
  });
  const tile = document.querySelector<HTMLElement>('[data-slot="app-watermark"]')!;
  try {
    expect(fillText.mock.calls.map((call) => call[0])).toEqual(['Demo (demo)', 'Internal']);
    tile.remove();
    await vi.waitFor(() => expect(tile.isConnected).toBe(true));
    tile.style.display = 'none';
    await vi.waitFor(() => expect(tile.style.display).toBe(''));
    await wrapper.setProps({ enabled: false });
    await flushPromises();
    expect(tile.isConnected).toBe(false);
  } finally {
    wrapper.unmount();
    context.mockRestore();
    url.mockRestore();
  }
});
