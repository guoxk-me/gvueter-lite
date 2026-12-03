// AI modified: match UTC calendar fields directly so browser previews and workers ignore DST.
function cronField(field: string, min: number, max: number) {
  const numbers = new Set<number>();
  for (const part of field.split(',')) {
    const match = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);
    if (!match) throw new Error('Invalid cron field');
    const range = match[1]!;
    const [first, last] = range.split('-').map(Number);
    const start = range === '*' ? min : first!;
    const end = range === '*' ? max : (last ?? first!);
    const step = Number(match[2] ?? 1);
    if (
      start < min ||
      end > max ||
      start > end ||
      step < 1 ||
      step > max - min + 1 ||
      (match[2] && range !== '*' && last === undefined)
    )
      throw new Error('Invalid cron range');
    for (let n = start; n <= end; n += step) numbers.add(n);
  }
  return [...numbers].sort((a, b) => a - b);
}

export function getNextCronDate(expression: string, after = new Date()): Date {
  if (!expression || expression.length > 100 || /[^0-9 *,/-]/.test(expression))
    throw new Error('Invalid cron expression');
  const parts = expression.trim().split(/ +/);
  if (parts.length !== 5) throw new Error('Expected five UTC cron fields');
  const [minute, hour, day, month, weekday] = parts as [string, string, string, string, string];
  const minutes = cronField(minute, 0, 59),
    hours = cronField(hour, 0, 23);
  const days = cronField(day, 1, 31),
    months = cronField(month, 1, 12);
  const weekdays = cronField(weekday, 0, 7).map((n) => n % 7);
  const date = new Date(after);
  date.setUTCSeconds(0, 0);
  date.setUTCMinutes(date.getUTCMinutes() + 1);
  const limit = date.getUTCFullYear() + 400;
  while (date.getUTCFullYear() <= limit) {
    if (!months.includes(date.getUTCMonth() + 1)) {
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 1);
      date.setUTCHours(0, 0);
      continue;
    }
    const dom = days.includes(date.getUTCDate()),
      dow = weekdays.includes(date.getUTCDay());
    if (day.startsWith('*') || weekday.startsWith('*') ? dom && dow : dom || dow) {
      for (const h of hours) {
        if (h < date.getUTCHours()) continue;
        const m = minutes.find((n) => h > date.getUTCHours() || n >= date.getUTCMinutes());
        if (m !== undefined) {
          date.setUTCHours(h, m);
          return date;
        }
      }
    }
    date.setUTCDate(date.getUTCDate() + 1);
    date.setUTCHours(0, 0);
  }
  throw new Error('No matching calendar date');
}
