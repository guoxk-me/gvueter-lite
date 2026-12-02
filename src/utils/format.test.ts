import { expect, test } from 'vite-plus/test';
import { formatDateTime, formatBytes, formatInitial, summarizeUserAgent } from './format';
test('display helpers retain fallbacks and the units used by each view', () => {
  expect(formatDateTime(null)).toBe('—');
  expect(formatDateTime('bad')).toBe('bad');
  expect(formatDateTime(0, 'en-US')).toBe(formatDateTime(new Date(0), 'en-US'));
  expect(formatBytes(1024)).toBe('1.0 KB');
  expect(formatBytes(1048576)).toBe('1.00 MB');
  expect(formatBytes(1024 ** 3, 'en-US', 'memory')).toBe('1 GiB');
  expect(formatInitial(' alice')).toBe('A');
  expect(formatInitial('')).toBe('?');
  expect(summarizeUserAgent('', 'Unknown')).toBe('Unknown');
  expect(summarizeUserAgent('Windows Chrome/120', '')).toBe('Windows · Chrome');
});
