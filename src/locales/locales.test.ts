import { test, expect } from 'vite-plus/test';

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

test('migrated namespaces remain available at their public lookup paths', () => {
  const paths = messagePaths(zhCN);
  for (const prefix of [
    'shell.tools',
    'shell.screenLock',
    'pages.system.scope',
    'pages.system.loginSecurity',
    'pages.system.monitor',
    'pages.components.detail',
    'pages.components.charts',
    'common.managementFeedback',
    'common.moduleActions',
  ]) {
    expect(
      paths.some((key) => key.startsWith(prefix + '.')),
      prefix,
    ).toBe(true);
  }
});
