import { afterEach, expect, test } from 'vite-plus/test';
import { detectBrowserLocale, getCurrentLocale, normalizeLocale, setAppLocale, t } from './index';
import { zhCN } from './zh-CN';
import { enUS } from './en-US';

function collectKeys(record: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(record)
    .flatMap(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return collectKeys(value as Record<string, unknown>, path);
      }
      return [path];
    })
    .sort();
}

afterEach(() => {
  setAppLocale('zh-CN');
});

test('normalizeLocale maps Chinese and English tags and rejects unsupported locales', () => {
  expect(normalizeLocale('zh')).toBe('zh-CN');
  expect(normalizeLocale('zh-CN')).toBe('zh-CN');
  expect(normalizeLocale('zh-Hans-SG')).toBe('zh-CN');
  expect(normalizeLocale('en')).toBe('en-US');
  expect(normalizeLocale('en-GB')).toBe('en-US');
  expect(normalizeLocale('en-US')).toBe('en-US');
  expect(normalizeLocale('fr-FR')).toBeNull();
  expect(normalizeLocale('ja-JP')).toBeNull();
  expect(normalizeLocale('')).toBeNull();
  expect(normalizeLocale(null)).toBeNull();
});

test('detectBrowserLocale prefers the first supported language and falls back to zh-CN', () => {
  expect(detectBrowserLocale(['en-GB', 'zh-CN'])).toBe('en-US');
  expect(detectBrowserLocale(['fr-FR', 'en-US'])).toBe('en-US');
  expect(detectBrowserLocale(['ja-JP', 'zh-TW'])).toBe('zh-CN');
  expect(detectBrowserLocale(['de-DE', 'fr-FR'])).toBe('zh-CN');
  expect(detectBrowserLocale([])).toBe('zh-CN');
});

test('zh-CN and en-US dictionaries declare the exact same leaf keys', () => {
  expect(collectKeys(enUS)).toEqual(collectKeys(zhCN));
});

test('setAppLocale switches runtime translations and updates document lang', async () => {
  setAppLocale('zh-CN');
  expect(getCurrentLocale()).toBe('zh-CN');
  expect(document.documentElement.lang).toBe('zh-CN');
  expect(t('nav.pages.home')).toBe('首页');

  await setAppLocale('en-US');
  expect(getCurrentLocale()).toBe('en-US');
  expect(document.documentElement.lang).toBe('en-US');
  expect(t('nav.pages.home')).toBe('Home');
});

test('the latest language selection wins concurrent loads', async () => {
  await Promise.all([setAppLocale('en-US'), setAppLocale('zh-CN')]);
  expect(getCurrentLocale()).toBe('zh-CN');
  expect(t('nav.pages.home')).toBe('首页');
});
