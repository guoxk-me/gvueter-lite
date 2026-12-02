// AI modified: preserve the displayed precision for lists, compact session times and audit events.
export function formatDateTime(
  value: string | number | Date | null | undefined,
  locale?: string,
  precision: 'minute' | 'second' | 'compact' | 'local' = 'minute',
) {
  if (value == null || value === '') return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  if (precision === 'local') return date.toLocaleString(locale);
  return date.toLocaleString(locale, {
    year: precision === 'compact' ? undefined : 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: precision === 'second' ? '2-digit' : undefined,
  });
}

export function formatBytes(bytes: number, locale?: string, units: 'file' | 'memory' = 'file') {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (units === 'memory') {
    const gib = bytes >= 1024 ** 3;
    return (
      new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
        bytes / 1024 ** (gib ? 3 : 2),
      ) + (gib ? ' GiB' : ' MiB')
    );
  }
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 ** 2).toFixed(2) + ' MB';
}

export function formatInitial(name: string) {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

export function summarizeUserAgent(ua: string, unknownLabel: string): string {
  if (!ua) return unknownLabel;
  const os = /mac os x/i.test(ua)
    ? 'macOS'
    : /windows/i.test(ua)
      ? 'Windows'
      : /iphone|ipad/i.test(ua)
        ? 'iOS'
        : /android/i.test(ua)
          ? 'Android'
          : /linux/i.test(ua)
            ? 'Linux'
            : '';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome\//i.test(ua)
      ? 'Chrome'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /safari\//i.test(ua)
          ? 'Safari'
          : '';
  const parts = [os, browser].filter(Boolean);
  return parts.length ? parts.join(' · ') : ua.slice(0, 48);
}
