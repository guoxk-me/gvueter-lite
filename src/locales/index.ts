import { getCurrentInstance } from 'vue';
import { createI18n, useI18n } from 'vue-i18n';
import { supportedLocales, type AppLocale, type LocalePreference } from './types.ts';
import type { MessageSchema } from './zh-CN.ts';

export { supportedLocales, type AppLocale, type LocalePreference, type MessageSchema };

export function normalizeLocale(input: unknown): AppLocale | null {
  if (typeof input !== 'string') return null;
  const tag = input.trim().toLowerCase();
  if (!tag) return null;
  if (tag === 'zh' || tag.startsWith('zh-')) return 'zh-CN';
  if (tag === 'en' || tag.startsWith('en-')) return 'en-US';
  return null;
}

export function detectBrowserLocale(languages?: readonly string[]): AppLocale {
  const candidates =
    languages ??
    (typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : []);
  for (const candidate of candidates) {
    const matched = normalizeLocale(candidate);
    if (matched) return matched;
  }
  return 'zh-CN';
}

export const i18n = createI18n<[MessageSchema], AppLocale, false>({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
});

type GlobalComposer = typeof i18n.global;

export function getCurrentLocale(): AppLocale {
  return i18n.global.locale.value;
}

let requestedLocale: AppLocale = 'zh-CN';
const installedLocales = new Set<AppLocale>();
export async function setAppLocale(locale: AppLocale) {
  requestedLocale = locale;
  if (!installedLocales.has(locale)) {
    const messages =
      locale === 'zh-CN' ? (await import('./zh-CN.ts')).zhCN : (await import('./en-US.ts')).enUS;
    i18n.global.setLocaleMessage(locale, messages);
    installedLocales.add(locale);
  }
  // AI modified: a slower download must never overwrite a newer language choice.
  if (locale !== requestedLocale) return;
  i18n.global.locale.value = locale;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

export function t(key: string, params?: Record<string, string | number>): string {
  return params ? i18n.global.t(key, params) : i18n.global.t(key);
}

// AI modified: prefer the installed Vue i18n plugin while falling back safely for isolated component tests.
export function useAppI18n(): GlobalComposer {
  if (getCurrentInstance()) {
    try {
      return useI18n<{ message: MessageSchema }, AppLocale>({
        useScope: 'global',
      }) as unknown as GlobalComposer;
    } catch {
      /* Isolated unit tests may mount a component without app.use(i18n). */
    }
  }
  return i18n.global;
}
