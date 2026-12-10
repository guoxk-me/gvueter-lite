import { Monitor, Moon, Sun } from '@lucide/vue';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { expect, test, vi } from 'vite-plus/test';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from '@/composables/use-display-preferences';
import { setAppLocale } from '@/locales';
import ColorModeSwitcher from './ColorModeSwitcher.vue';

test('cycles the saved mode, translates the next action and preserves the radial origin', async () => {
  const preferences = createDisplayPreferences({ getBrowserLanguages: () => ['zh-CN'] });
  const setMode = vi.spyOn(preferences, 'setColorMode');
  const wrapper = mount(ColorModeSwitcher, {
    global: { provide: { [displayPreferencesKeySymbol]: preferences } },
  });
  try {
    await preferences.waitForLocale();
    const button = wrapper.get('button');
    expect(button.attributes('aria-label')).toBe('切换到浅色模式');
    await setAppLocale('en-US');
    await nextTick();
    for (const [mode, icon, label, nextMode] of [
      ['system', Monitor, 'Switch to light mode', 'light'],
      ['light', Sun, 'Switch to dark mode', 'dark'],
      ['dark', Moon, 'Switch to system mode', 'system'],
    ] as const) {
      expect(button.attributes('data-color-mode')).toBe(mode);
      expect(button.attributes('aria-label')).toBe(label);
      expect(wrapper.findComponent(icon).exists()).toBe(true);
      await button.trigger('click', { clientX: 16, clientY: 24 });
      expect(setMode).toHaveBeenLastCalledWith(nextMode, {
        kind: 'radial',
        origin: { x: 16, y: 24 },
      });
      expect(preferences.colorMode.value).toBe(nextMode);
    }
    expect(button.attributes('data-color-mode')).toBe('system');
  } finally {
    wrapper.unmount();
    preferences.dispose();
    await setAppLocale('zh-CN');
  }
});
