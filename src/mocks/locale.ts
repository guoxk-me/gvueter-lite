import { normalizeLocale, type AppLocale } from '@/locales';

export function resolveRequestLocale(request?: Request): AppLocale {
  const header = request?.headers.get('Accept-Language');
  return normalizeLocale(header) ?? 'zh-CN';
}

export function pickMockCopy(locale: AppLocale, zh: string, en: string): string {
  return locale === 'en-US' ? en : zh;
}
