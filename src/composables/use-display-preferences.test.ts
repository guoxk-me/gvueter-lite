// AI modified: explicit imports expose dependencies to type and boundary checks.
import { effectScope } from 'vue';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { setAppLocale } from '@/locales';
import {
  createDisplayPreferences,
  displayPreferencesKey,
  type DisplayPreferencesEnvironment,
} from '@/composables/use-display-preferences';

const scopes: ReturnType<typeof effectScope>[] = [];

function createMockMediaQuery(initialDark = false) {
  let matches = initialDark;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql = {
    media: '(prefers-color-scheme: dark)',
    get matches() {
      return matches;
    },
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
  } as unknown as MediaQueryList;

  return {
    mql,
    setDark(next: boolean) {
      matches = next;
      const event = { matches: next, media: mql.media } as MediaQueryListEvent;
      for (const listener of listeners) listener(event);
    },
  };
}

function openPreferences(env: DisplayPreferencesEnvironment = {}) {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() =>
    createDisplayPreferences({
      getBrowserLanguages: () => ['zh-CN'],
      ...env,
    }),
  )!;
}

afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop());
  vi.restoreAllMocks();
  localStorage.removeItem(displayPreferencesKey);
  document.documentElement.classList.remove('dark', 'theme-switching');
  delete document.documentElement.dataset.defaultTheme;
  delete document.documentElement.dataset.defaultLocale;
  delete document.documentElement.dataset.themeTransition;
  document.documentElement.lang = 'zh-CN';
  document.querySelector('meta[name="color-scheme"]')?.remove();
  setAppLocale('zh-CN');
});

test('startup waits for the latest language if a superseded dictionary fails to load', async () => {
  let failChinese!: (error: Error) => void;
  let finishEnglish!: () => void;
  const chinese = new Promise<void>((_, reject) => {
    failChinese = reject;
  });
  const english = new Promise<void>((resolve) => {
    finishEnglish = resolve;
  });
  const preferences = openPreferences({
    applyLocale: (locale) => (locale === 'zh-CN' ? chinese : english),
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const ready = vi.fn();
  const startup = preferences.waitForLocale().then(ready);
  preferences.setLocale('en-US');
  failChinese(new Error('interrupted download'));
  await Promise.resolve();
  expect(ready).not.toHaveBeenCalled();
  finishEnglish();
  await startup;
  expect(ready).toHaveBeenCalledOnce();
});

// AI modified: explicit browser language must survive a reload on a fixed-language installation.
test('installed defaults respect user choices and return on reset', () => {
  document.documentElement.dataset.defaultTheme = 'dark';
  document.documentElement.dataset.defaultLocale = 'en-US';
  const preferences = openPreferences();
  expect(preferences.resolvedColorMode.value).toBe('dark');
  expect(preferences.resolvedLocale.value).toBe('en-US');
  preferences.setLocale('auto');
  preferences.setColorMode('light');
  const restored = openPreferences();
  expect(restored.resolvedLocale.value).toBe('zh-CN');
  expect(restored.resolvedColorMode.value).toBe('light');
  restored.resetPreferences();
  expect(restored.resolvedLocale.value).toBe('en-US');
  expect(restored.resolvedColorMode.value).toBe('dark');
});

test('persists only explicit overrides and resets by deleting the preference key', () => {
  localStorage.setItem(
    displayPreferencesKey,
    JSON.stringify({
      collapsed: true,
      showTabs: false,
      colorMode: 'dark',
      locale: 'en-US',
      tabs: ['old-page'],
    }),
  );
  const preferences = openPreferences();
  expect(preferences.collapsed.value).toBe(true);
  expect(preferences.showTabs.value).toBe(false);
  expect(preferences.colorMode.value).toBe('dark');
  expect(preferences.resolvedColorMode.value).toBe('dark');
  expect(preferences.localePreference.value).toBe('en-US');
  expect(preferences.resolvedLocale.value).toBe('en-US');
  expect(document.documentElement.classList.contains('dark')).toBe(true);

  preferences.collapsed.value = false;
  expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({
    collapsed: false,
    showTabs: false,
    colorMode: 'dark',
    locale: 'en-US',
  });

  preferences.setLocale('auto');
  expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({
    collapsed: false,
    showTabs: false,
    colorMode: 'dark',
  });

  preferences.resetPreferences();
  expect(localStorage.getItem(displayPreferencesKey)).toBeNull();
  expect(preferences.collapsed.value).toBe(false);
  expect(preferences.showTabs.value).toBe(true);
  expect(preferences.colorMode.value).toBe('system');
  expect(preferences.localePreference.value).toBe('auto');
  expect(preferences.resolvedLocale.value).toBe('zh-CN');
});

test('auto-detected browser locale is never stored as an explicit override and responds to languagechange', () => {
  let browserLanguages: string[] = ['en-GB'];
  const preferences = openPreferences({
    getBrowserLanguages: () => browserLanguages,
  });
  expect(preferences.localePreference.value).toBe('auto');
  expect(preferences.resolvedLocale.value).toBe('en-US');
  expect(localStorage.getItem(displayPreferencesKey)).toBeNull();

  browserLanguages = ['fr-FR'];
  window.dispatchEvent(new Event('languagechange'));
  expect(preferences.resolvedLocale.value).toBe('zh-CN');
  expect(localStorage.getItem(displayPreferencesKey)).toBeNull();
});

test('colorMode follows system changes in system mode while preserving explicit overrides', () => {
  const meta = document.createElement('meta');
  meta.name = 'color-scheme';
  meta.content = 'light dark';
  document.head.appendChild(meta);

  const media = createMockMediaQuery(false);
  const preferences = openPreferences({ matchMedia: () => media.mql });
  expect(preferences.colorMode.value).toBe('system');
  expect(preferences.resolvedColorMode.value).toBe('light');
  expect(meta.content).toBe('light dark');
  expect(document.documentElement.classList.contains('dark')).toBe(false);

  media.setDark(true);
  expect(preferences.resolvedColorMode.value).toBe('dark');
  expect(meta.content).toBe('light dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);

  preferences.setColorMode('light');
  expect(preferences.resolvedColorMode.value).toBe('light');
  expect(meta.content).toBe('light');
  expect(document.documentElement.classList.contains('dark')).toBe(false);

  // System switching to light and back to dark must not clear the user's explicit override.
  media.setDark(false);
  media.setDark(true);
  expect(preferences.colorMode.value).toBe('light');
  expect(preferences.resolvedColorMode.value).toBe('light');
  expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({ colorMode: 'light' });
});

test('syncs valid updates from other windows via storage event without write-back loops', () => {
  const setItemSpy = vi.spyOn(localStorage, 'setItem');
  const preferences = openPreferences();
  setItemSpy.mockClear();

  const event = new StorageEvent('storage', {
    key: displayPreferencesKey,
    newValue: JSON.stringify({ collapsed: true, colorMode: 'dark', locale: 'en-US' }),
  });
  window.dispatchEvent(event);

  expect(preferences.collapsed.value).toBe(true);
  expect(preferences.colorMode.value).toBe('dark');
  expect(preferences.resolvedLocale.value).toBe('en-US');
  expect(setItemSpy).not.toHaveBeenCalled();

  const clearEvent = new StorageEvent('storage', {
    key: displayPreferencesKey,
    newValue: null,
  });
  window.dispatchEvent(clearEvent);
  expect(preferences.collapsed.value).toBe(false);
  expect(preferences.colorMode.value).toBe('system');
  expect(preferences.localePreference.value).toBe('auto');
  expect(setItemSpy).not.toHaveBeenCalled();
});

test.each(['{', '{"collapsed":"false","showTabs":0,"colorMode":"sepia","locale":"fr-FR"}'])(
  'invalid preference record %s safely falls back and can be reset',
  (saved) => {
    localStorage.setItem(displayPreferencesKey, saved);
    const preferences = openPreferences();
    expect(preferences.collapsed.value).toBe(false);
    expect(preferences.showTabs.value).toBe(true);
    expect(preferences.colorMode.value).toBe('system');
    expect(preferences.localePreference.value).toBe('auto');
    preferences.resetPreferences();
    expect(localStorage.getItem(displayPreferencesKey)).toBeNull();
  },
);

test('suppresses CSS transitions across the repaint frame when switching themes', () => {
  const frames: FrameRequestCallback[] = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

  const preferences = openPreferences();
  expect(document.documentElement.classList.contains('theme-switching')).toBe(false);

  preferences.setColorMode('dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(document.documentElement.classList.contains('theme-switching')).toBe(true);
  expect(frames).toHaveLength(1);

  frames.shift()!(16);
  expect(document.documentElement.classList.contains('theme-switching')).toBe(true);
  expect(frames).toHaveLength(1);

  frames.shift()!(32);
  expect(document.documentElement.classList.contains('theme-switching')).toBe(false);
});

test('runs radial and fade View Transitions when supported and cleans up on finish', async () => {
  let resolveReady!: () => void;
  let resolveFinished!: () => void;
  const startViewTransition = vi.fn((callback: () => void | Promise<void>) => {
    void callback();
    return {
      ready: new Promise<void>((resolve) => {
        resolveReady = resolve;
      }),
      finished: new Promise<void>((resolve) => {
        resolveFinished = resolve;
      }),
    };
  });
  const animate = vi.fn();
  const originalStartViewTransition = (
    document as Document & { startViewTransition?: typeof startViewTransition }
  ).startViewTransition;
  const originalAnimate = document.documentElement.animate;

  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: startViewTransition,
  });
  Object.defineProperty(document.documentElement, 'animate', {
    configurable: true,
    value: animate,
  });

  try {
    const preferences = openPreferences({
      matchMedia: (query) =>
        createMockMediaQuery(false).mql && { ...createMockMediaQuery(false).mql, media: query },
    });

    // No-op visual switch (system light -> explicit light) skips View Transition.
    preferences.setColorMode('light', { kind: 'radial', origin: { x: 20, y: 20 } });
    expect(startViewTransition).not.toHaveBeenCalled();

    // Radial switch from light -> dark expands from origin and cleans up on finished.
    preferences.setColorMode('dark', { kind: 'radial', origin: { x: 100, y: 40 } });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.themeTransition).toBe('radial');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);

    resolveReady();
    await Promise.resolve();
    expect(animate).toHaveBeenCalledWith(
      expect.objectContaining({
        clipPath: [
          'circle(0px at 100px 40px)',
          expect.stringMatching(/^circle\([\d.]+px at 100px 40px\)$/),
        ],
      }),
      expect.objectContaining({
        pseudoElement: '::view-transition-new(root)',
      }),
    );

    resolveFinished();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.documentElement.classList.contains('theme-switching')).toBe(false);

    // Fade switch from dark -> light uses CSS crossfade without JS clipPath animate.
    animate.mockClear();
    preferences.setColorMode('light', { kind: 'fade' });
    expect(startViewTransition).toHaveBeenCalledTimes(2);
    expect(document.documentElement.dataset.themeTransition).toBe('fade');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    resolveReady();
    resolveFinished();
    await Promise.resolve();
    await Promise.resolve();
    expect(animate).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.documentElement.classList.contains('theme-switching')).toBe(false);
  } finally {
    if (originalStartViewTransition === undefined) {
      Reflect.deleteProperty(document, 'startViewTransition');
    } else {
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        value: originalStartViewTransition,
      });
    }
    if (originalAnimate === undefined) {
      Reflect.deleteProperty(document.documentElement, 'animate');
    } else {
      Object.defineProperty(document.documentElement, 'animate', {
        configurable: true,
        value: originalAnimate,
      });
    }
  }
});

test('skips View Transitions when prefers-reduced-motion is enabled', () => {
  const startViewTransition = vi.fn();
  const originalStartViewTransition = (
    document as Document & { startViewTransition?: typeof startViewTransition }
  ).startViewTransition;
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: startViewTransition,
  });

  try {
    const preferences = openPreferences({
      matchMedia: (query) => createMockMediaQuery(query === '(prefers-reduced-motion: reduce)').mql,
    });
    preferences.setColorMode('dark', { kind: 'radial', origin: { x: 50, y: 50 } });
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
  } finally {
    if (originalStartViewTransition === undefined) {
      Reflect.deleteProperty(document, 'startViewTransition');
    } else {
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        value: originalStartViewTransition,
      });
    }
  }
});

test('unavailable storage keeps display changes usable and reports that they cannot be remembered', () => {
  const failingStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  const preferences = openPreferences({ storage: failingStorage });
  expect(preferences.canRememberPreferences.value).toBe(false);
  preferences.collapsed.value = true;
  preferences.showTabs.value = false;
  preferences.setColorMode('dark');
  preferences.setLocale('en-US');
  expect(preferences.collapsed.value).toBe(true);
  expect(preferences.showTabs.value).toBe(false);
  expect(preferences.resolvedColorMode.value).toBe('dark');
  expect(preferences.resolvedLocale.value).toBe('en-US');
  expect(preferences.canRememberPreferences.value).toBe(false);
  expect(() => preferences.resetPreferences()).not.toThrow();
  expect(preferences.showTabs.value).toBe(true);
  expect(preferences.colorMode.value).toBe('system');
});

test('restores, synchronizes and resets color, density and visual assistance independently', () => {
  localStorage.setItem(
    displayPreferencesKey,
    JSON.stringify({ accent: 'rose', density: 'tiny', visualAssist: 'grayscale' }),
  );
  const preferences = openPreferences();
  const appearance = document.documentElement.dataset;
  expect(appearance).toMatchObject({
    accent: 'rose',
    density: 'comfortable',
    visualAssist: 'grayscale',
  });
  preferences.density.value = 'compact';
  expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({
    accent: 'rose',
    density: 'compact',
    visualAssist: 'grayscale',
  });
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: displayPreferencesKey,
      newValue: JSON.stringify({ accent: 'blue', visualAssist: 'color-weak' }),
    }),
  );
  expect(appearance).toMatchObject({
    accent: 'blue',
    density: 'comfortable',
    visualAssist: 'color-weak',
  });
  preferences.resetPreferences();
  expect(appearance).toMatchObject({
    accent: 'neutral',
    density: 'comfortable',
    visualAssist: 'none',
  });
  expect(localStorage.getItem(displayPreferencesKey)).toBeNull();
});
