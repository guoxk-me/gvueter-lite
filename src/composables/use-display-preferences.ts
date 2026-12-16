// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  computed,
  getCurrentScope,
  inject,
  nextTick,
  onScopeDispose,
  readonly,
  shallowRef,
  watch,
  type InjectionKey,
} from 'vue';
import {
  detectBrowserLocale,
  normalizeLocale,
  setAppLocale,
  type AppLocale,
  type LocalePreference,
} from '@/locales';

export const displayPreferencesKey = 'gvueter.display-preferences.v1';

export type ColorMode = 'light' | 'dark' | 'system';
export type ResolvedColorMode = 'light' | 'dark';
export type ThemeTransitionKind = 'none' | 'fade' | 'radial';

export interface ThemeTransitionOptions {
  kind?: ThemeTransitionKind;
  origin?: { x: number; y: number };
}

interface ThemeViewTransition {
  ready: Promise<void>;
  finished: Promise<void>;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => ThemeViewTransition;
};

export const accentPresets = ['neutral', 'blue', 'emerald', 'violet', 'amber', 'rose'] as const;
export const uiDensities = ['comfortable', 'compact'] as const;
export const visualAssistModes = ['none', 'grayscale', 'color-weak'] as const;
export type AccentPreset = (typeof accentPresets)[number];
export type UiDensity = (typeof uiDensities)[number];
export type VisualAssistMode = (typeof visualAssistModes)[number];

export interface StoredDisplayPreferences {
  accent?: AccentPreset;
  density?: UiDensity;
  visualAssist?: VisualAssistMode;
  collapsed?: boolean;
  showTabs?: boolean;
  colorMode?: ColorMode;
  locale?: LocalePreference;
}

export interface DisplayPreferencesEnvironment {
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  matchMedia?: (query: string) => MediaQueryList;
  getBrowserLanguages?: () => readonly string[];
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  doc?: Document | null;
  applyLocale?: (locale: AppLocale) => void | Promise<void>;
}

function isColorMode(value: unknown): value is ColorMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

function parseStoredPreferences(raw: string | null): StoredDisplayPreferences {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const overrides: StoredDisplayPreferences = {};
    if (typeof record.collapsed === 'boolean') overrides.collapsed = record.collapsed;
    if (typeof record.showTabs === 'boolean') overrides.showTabs = record.showTabs;
    if (isColorMode(record.colorMode)) overrides.colorMode = record.colorMode;
    const accent = accentPresets.find((preset) => preset === record.accent);
    const density = uiDensities.find((choice) => choice === record.density);
    const visualAssist = visualAssistModes.find((mode) => mode === record.visualAssist);
    if (accent) overrides.accent = accent;
    if (density) overrides.density = density;
    if (visualAssist) overrides.visualAssist = visualAssist;
    const locale = record.locale === 'auto' ? 'auto' : normalizeLocale(record.locale);
    if (locale && record.locale === locale) overrides.locale = locale;
    return overrides;
  } catch {
    return {};
  }
}

// AI modified: browser-local display preferences store only explicit user overrides and sync across windows.
export function createDisplayPreferences(env: DisplayPreferencesEnvironment = {}) {
  const win = env.win === undefined ? (typeof window !== 'undefined' ? window : null) : env.win;
  const doc = env.doc === undefined ? (typeof document !== 'undefined' ? document : null) : env.doc;
  const resolveStorage = () => {
    if (env.storage !== undefined) return env.storage;
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  };
  const applyLocale = env.applyLocale ?? setAppLocale;

  const canRememberPreferences = shallowRef(true);
  let explicitOverrides: StoredDisplayPreferences = {};

  function readOverridesFromStorage(): StoredDisplayPreferences {
    try {
      const storage = resolveStorage();
      if (!storage) {
        canRememberPreferences.value = false;
        return {};
      }
      return parseStoredPreferences(storage.getItem(displayPreferencesKey));
    } catch {
      canRememberPreferences.value = false;
      return {};
    }
  }

  explicitOverrides = readOverridesFromStorage();

  const accent = shallowRef<AccentPreset>(explicitOverrides.accent ?? 'neutral');
  const density = shallowRef<UiDensity>(explicitOverrides.density ?? 'comfortable');
  const visualAssist = shallowRef<VisualAssistMode>(explicitOverrides.visualAssist ?? 'none');
  const collapsed = shallowRef(explicitOverrides.collapsed ?? false);
  const showTabs = shallowRef(explicitOverrides.showTabs ?? true);
  // AI modified: storage resets and initial paint share the same installation defaults.
  const defaults = doc?.documentElement?.dataset;
  const defaultTheme = isColorMode(defaults?.defaultTheme) ? defaults.defaultTheme : 'system';
  const defaultLocale = normalizeLocale(defaults?.defaultLocale) ?? 'auto';
  const colorMode = shallowRef<ColorMode>(explicitOverrides.colorMode ?? defaultTheme);
  const localePreference = shallowRef<LocalePreference>(explicitOverrides.locale ?? defaultLocale);

  const queryMedia =
    env.matchMedia ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? (q: string) => window.matchMedia(q)
      : undefined);
  const darkMediaQuery = queryMedia ? queryMedia('(prefers-color-scheme: dark)') : null;
  const systemColorMode = shallowRef<ResolvedColorMode>(darkMediaQuery?.matches ? 'dark' : 'light');
  const resolvedColorMode = computed<ResolvedColorMode>(() =>
    colorMode.value === 'system' ? systemColorMode.value : colorMode.value,
  );

  const readBrowserLocale = () => detectBrowserLocale(env.getBrowserLanguages?.());
  const browserLocale = shallowRef<AppLocale>(readBrowserLocale());
  const resolvedLocale = computed<AppLocale>(() =>
    localePreference.value === 'auto' ? browserLocale.value : localePreference.value,
  );

  let isApplyingExternalUpdate = false;
  let themeSwitchFrame: number | null = null;
  let isInViewTransition = false;
  let activeViewTransitionToken = 0;

  function prefersReducedMotion(): boolean {
    return Boolean(queryMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  function persistOverrides() {
    try {
      const storage = resolveStorage();
      if (!storage) {
        canRememberPreferences.value = false;
        return;
      }
      const keys = Object.keys(explicitOverrides);
      if (!keys.length) {
        storage.removeItem(displayPreferencesKey);
      } else {
        storage.setItem(displayPreferencesKey, JSON.stringify(explicitOverrides));
      }
      canRememberPreferences.value = true;
    } catch {
      canRememberPreferences.value = false;
    }
  }

  function syncDomColorMode() {
    if (!doc) return;
    const root = doc.documentElement;
    const isDark = resolvedColorMode.value === 'dark';
    const themeChanged = root.classList.contains('dark') !== isDark;
    const view = doc.defaultView;

    if (themeChanged) {
      if (themeSwitchFrame !== null && view?.cancelAnimationFrame) {
        view.cancelAnimationFrame(themeSwitchFrame);
        themeSwitchFrame = null;
      }
      root.classList.add('theme-switching');
    }

    root.classList.toggle('dark', isDark);
    const meta = doc.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', colorMode.value === 'system' ? 'light dark' : colorMode.value);
    }

    if (themeChanged) {
      // AI modified: keep transitions disabled through the repaint frame so surfaces and controls switch atomically.
      void root.offsetHeight;
      if (isInViewTransition) return;
      if (view?.requestAnimationFrame) {
        themeSwitchFrame = view.requestAnimationFrame(() => {
          themeSwitchFrame = view.requestAnimationFrame(() => {
            themeSwitchFrame = null;
            root.classList.remove('theme-switching');
          });
        });
      } else {
        root.classList.remove('theme-switching');
      }
    }
  }

  let localeReady: Promise<void>;
  function syncLocale() {
    localeReady = Promise.resolve(applyLocale(resolvedLocale.value));
    void localeReady.catch((error: unknown) =>
      console.error('Language pack could not be loaded', error),
    );
  }

  // AI modified: another tab can select a new language while the first dictionary is loading.
  async function waitForLocale(): Promise<void> {
    let pending: Promise<void>;
    do {
      pending = localeReady;
      try {
        await pending;
      } catch (error) {
        if (pending === localeReady) throw error;
      }
    } while (pending !== localeReady);
  }

  // AI modified: write each explicit appearance choice while applying external changes without echoing them.
  const appearanceStops = (
    [
      ['accent', accent],
      ['density', density],
      ['visualAssist', visualAssist],
    ] as const
  ).map(([key, choice]) =>
    watch(
      choice,
      (selected, previous) => {
        if (doc) doc.documentElement.dataset[key] = selected;
        if (previous === undefined || isApplyingExternalUpdate) return;
        explicitOverrides = { ...explicitOverrides, [key]: selected };
        persistOverrides();
      },
      { immediate: true, flush: 'sync' },
    ),
  );

  const stopCollapsedWatch = watch(
    collapsed,
    (value) => {
      if (isApplyingExternalUpdate) return;
      explicitOverrides = { ...explicitOverrides, collapsed: value };
      persistOverrides();
    },
    { flush: 'sync' },
  );

  const stopShowTabsWatch = watch(
    showTabs,
    (value) => {
      if (isApplyingExternalUpdate) return;
      explicitOverrides = { ...explicitOverrides, showTabs: value };
      persistOverrides();
    },
    { flush: 'sync' },
  );

  const stopColorModeWatch = watch(
    colorMode,
    (value) => {
      if (isApplyingExternalUpdate) return;
      explicitOverrides = { ...explicitOverrides, colorMode: value };
      persistOverrides();
    },
    { flush: 'sync' },
  );

  const stopLocalePrefWatch = watch(
    localePreference,
    (value) => {
      if (isApplyingExternalUpdate) return;
      if (value === 'auto' && defaultLocale === 'auto') {
        const next = { ...explicitOverrides };
        delete next.locale;
        explicitOverrides = next;
      } else {
        explicitOverrides = { ...explicitOverrides, locale: value };
      }
      persistOverrides();
    },
    { flush: 'sync' },
  );

  const stopColorSync = watch([colorMode, resolvedColorMode], syncDomColorMode, {
    immediate: true,
    flush: 'sync',
  });
  const stopLocaleSync = watch(resolvedLocale, syncLocale, { immediate: true, flush: 'sync' });

  function handleMediaChange(event: MediaQueryListEvent) {
    systemColorMode.value = event.matches ? 'dark' : 'light';
  }
  darkMediaQuery?.addEventListener?.('change', handleMediaChange);

  function handleLanguageChange() {
    browserLocale.value = readBrowserLocale();
  }
  win?.addEventListener('languagechange', handleLanguageChange);

  function handleStorageEvent(event: StorageEvent) {
    if (event.key !== null && event.key !== displayPreferencesKey) return;
    const nextOverrides = event.key === null ? {} : parseStoredPreferences(event.newValue);
    isApplyingExternalUpdate = true;
    try {
      explicitOverrides = nextOverrides;
      accent.value = nextOverrides.accent ?? 'neutral';
      density.value = nextOverrides.density ?? 'comfortable';
      visualAssist.value = nextOverrides.visualAssist ?? 'none';
      collapsed.value = nextOverrides.collapsed ?? false;
      showTabs.value = nextOverrides.showTabs ?? true;
      colorMode.value = nextOverrides.colorMode ?? defaultTheme;
      localePreference.value = nextOverrides.locale ?? defaultLocale;
    } finally {
      isApplyingExternalUpdate = false;
    }
  }
  win?.addEventListener('storage', handleStorageEvent);

  function setColorMode(next: ColorMode, options?: ThemeTransitionOptions) {
    const kind = options?.kind ?? 'none';
    const nextResolved: ResolvedColorMode = next === 'system' ? systemColorMode.value : next;
    const transitionDoc = doc as ViewTransitionDocument | null;
    const canAnimate =
      kind !== 'none' &&
      nextResolved !== resolvedColorMode.value &&
      transitionDoc !== null &&
      typeof transitionDoc.startViewTransition === 'function' &&
      transitionDoc.visibilityState !== 'hidden' &&
      !prefersReducedMotion();

    if (!canAnimate) {
      colorMode.value = next;
      return;
    }

    const root = transitionDoc.documentElement;
    const view = transitionDoc.defaultView;
    const token = ++activeViewTransitionToken;
    isInViewTransition = true;
    if (themeSwitchFrame !== null && view?.cancelAnimationFrame) {
      view.cancelAnimationFrame(themeSwitchFrame);
      themeSwitchFrame = null;
    }
    root.dataset.themeTransition = kind;

    let transition: ThemeViewTransition;
    try {
      transition = transitionDoc.startViewTransition(async () => {
        colorMode.value = next;
        await nextTick();
      });
    } catch {
      isInViewTransition = false;
      delete root.dataset.themeTransition;
      colorMode.value = next;
      return;
    }

    if (kind === 'radial') {
      const viewportWidth = view?.innerWidth ?? root.clientWidth;
      const viewportHeight = view?.innerHeight ?? root.clientHeight;
      const x = options?.origin?.x ?? viewportWidth / 2;
      const y = options?.origin?.y ?? viewportHeight / 2;
      const endRadius = Math.hypot(Math.max(x, viewportWidth - x), Math.max(y, viewportHeight - y));
      void transition.ready
        .then(() => {
          if (token !== activeViewTransitionToken) return;
          root.animate?.(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
            },
            {
              duration: 380,
              easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {
          /* View transition may be skipped when interrupted or backgrounded. */
        });
    }

    void transition.finished
      .catch(() => {
        /* Ignore rejected transition promises after skip or interrupt. */
      })
      .finally(() => {
        if (token !== activeViewTransitionToken) return;
        isInViewTransition = false;
        delete root.dataset.themeTransition;
        root.classList.remove('theme-switching');
      });
  }

  function setLocale(next: LocalePreference) {
    localePreference.value = next;
  }

  function resetPreferences() {
    isApplyingExternalUpdate = true;
    try {
      explicitOverrides = {};
      accent.value = 'neutral';
      density.value = 'comfortable';
      visualAssist.value = 'none';
      collapsed.value = false;
      showTabs.value = true;
      colorMode.value = defaultTheme;
      localePreference.value = defaultLocale;
      browserLocale.value = readBrowserLocale();
    } finally {
      isApplyingExternalUpdate = false;
    }
    try {
      const storage = resolveStorage();
      if (!storage) {
        canRememberPreferences.value = false;
        return;
      }
      storage.removeItem(displayPreferencesKey);
      canRememberPreferences.value = true;
    } catch {
      canRememberPreferences.value = false;
    }
  }

  function dispose() {
    activeViewTransitionToken += 1;
    isInViewTransition = false;
    if (themeSwitchFrame !== null && doc?.defaultView?.cancelAnimationFrame) {
      doc.defaultView.cancelAnimationFrame(themeSwitchFrame);
      themeSwitchFrame = null;
    }
    if (doc) {
      delete doc.documentElement.dataset.themeTransition;
      doc.documentElement.classList.remove('theme-switching');
    }
    appearanceStops.forEach((stop) => stop());
    stopCollapsedWatch();
    stopShowTabsWatch();
    stopColorModeWatch();
    stopLocalePrefWatch();
    stopColorSync();
    stopLocaleSync();
    darkMediaQuery?.removeEventListener?.('change', handleMediaChange);
    win?.removeEventListener('languagechange', handleLanguageChange);
    win?.removeEventListener('storage', handleStorageEvent);
  }

  if (getCurrentScope()) {
    onScopeDispose(dispose);
  }

  return {
    accent,
    density,
    visualAssist,
    collapsed,
    showTabs,
    colorMode,
    systemColorMode: readonly(systemColorMode),
    resolvedColorMode,
    localePreference,
    browserLocale: readonly(browserLocale),
    resolvedLocale,
    waitForLocale,
    canRememberPreferences: readonly(canRememberPreferences),
    setColorMode,
    setLocale,
    resetPreferences,
    dispose,
  };
}

export type DisplayPreferences = ReturnType<typeof createDisplayPreferences>;

export const displayPreferencesKeySymbol: InjectionKey<DisplayPreferences> =
  Symbol('display-preferences');

export function useDisplayPreferences(): DisplayPreferences {
  return inject(displayPreferencesKeySymbol, () => createDisplayPreferences(), true);
}
