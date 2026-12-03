import { it, expect } from 'vite-plus/test';
import { getNextCronDate } from './job-cron';
it.each([
  ['*/15 * * * *', '2026-12-31T23:59:59Z', '2027-01-01T00:00:00.000Z'],
  ['0,30 2-3 * * 7', '2026-12-05T12:00:00Z', '2026-12-06T02:00:00.000Z'],
  ['0 0 29 2 *', '2096-02-29T00:00:00Z', '2104-02-29T00:00:00.000Z'],
  ['0 0 1 * 0', '2026-12-02T12:00:00Z', '2026-12-06T00:00:00.000Z'],
])('finds next UTC occurrence of %s', (cron, after, next) =>
  expect(getNextCronDate(cron, new Date(after)).toISOString()).toBe(next),
);
it.each([
  '',
  '60 * * * *',
  '* * * *',
  '*/0 * * * *',
  '0 0 30 2 *',
  '1-0 * * * *',
  '* * * * 8',
  '* * * * *\n',
])('rejects %j', (cron) => expect(() => getNextCronDate(cron)).toThrow());
