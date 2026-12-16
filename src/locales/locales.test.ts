import { createI18n } from 'vue-i18n';
import { test, expect, vi } from 'vite-plus/test';

import { zhCN } from './zh-CN';
import { enUS } from './en-US';

function messagePaths(messages: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(messages)
    .flatMap(([key, message]) => {
      const path = prefix + key;
      return typeof message === 'string'
        ? [path]
        : messagePaths(message as Record<string, unknown>, path + '.');
    })
    .sort();
}
test('English and Chinese expose the same message paths', () => {
  expect(messagePaths(enUS)).toEqual(messagePaths(zhCN));
});

// AI modified: matching keys can still contain invalid syntax or lose interpolation arguments.
test('both locales compile and use the same interpolation parameters', () => {
  const messages = { 'zh-CN': zhCN, 'en-US': enUS };
  const compiler = createI18n({ legacy: false, locale: 'zh-CN', fallbackLocale: false, messages });
  const warn = vi.spyOn(console, 'warn');
  const error = vi.spyOn(console, 'error');
  try {
    for (const path of messagePaths(zhCN)) {
      const parameters = (['zh-CN', 'en-US'] as const).map((locale) => {
        compiler.global.locale.value = locale;
        const message = compiler.global.tm(path);
        expect(compiler.global.t(path), locale + ':' + path).toBeTypeOf('string');
        expect(warn, locale + ':' + path).not.toHaveBeenCalled();
        expect(error, locale + ':' + path).not.toHaveBeenCalled();
        return [...new Set(String(message).match(/\{[\w$-]+\}/g))].sort();
      });
      expect(parameters[0], path).toEqual(parameters[1]);
    }
  } finally {
    warn.mockRestore();
    error.mockRestore();
  }
});

test('migrated namespaces remain available at their public lookup paths', () => {
  const paths = messagePaths(zhCN);
  for (const prefix of [
    'shell.tools',
    'pages.system.users',
    'pages.system.roles',
    'common.moduleActions',
  ]) {
    expect(
      paths.some((key) => key.startsWith(prefix + '.')),
      prefix,
    ).toBe(true);
  }
});
