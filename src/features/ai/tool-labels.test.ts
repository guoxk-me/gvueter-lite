import { describe, expect, it } from 'vite-plus/test';
import { formatToolLabel, runStatusBadgeClass, stepStatusTextClass } from './tool-labels';

describe('tool-labels', () => {
  const translate = (key: string) => `translated:${key}`;

  it('resolves known built-in tools via i18n keys', () => {
    expect(formatToolLabel('gvueter_prepare_user', translate)).toBe(
      'translated:shell.ai.toolNames.gvueter_prepare_user',
    );
    expect(formatToolLabel('gvueter_list_roles', translate)).toBe(
      'translated:shell.ai.toolNames.gvueter_list_roles',
    );
    expect(formatToolLabel('ai_search_history', translate)).toBe(
      'translated:shell.ai.toolNames.ai_search_history',
    );
  });

  it('formats unknown custom tools cleanly without prefix', () => {
    expect(formatToolLabel('gvueter_export_orders', translate)).toBe('export orders');
    expect(formatToolLabel('ai_custom_report', translate)).toBe('custom report');
    expect(formatToolLabel('products_sync', translate)).toBe('products sync');
  });

  it('returns semantic classes for run and step statuses', () => {
    expect(runStatusBadgeClass('completed')).toContain('emerald');
    expect(runStatusBadgeClass('failed')).toContain('destructive');
    expect(runStatusBadgeClass('running')).toContain('primary');
    expect(runStatusBadgeClass('interrupted')).toContain('amber');
    expect(runStatusBadgeClass('cancelled')).toContain('muted-foreground');

    expect(stepStatusTextClass('succeeded')).toContain('emerald');
    expect(stepStatusTextClass('rejected')).toContain('destructive');
    expect(stepStatusTextClass('approved')).toContain('primary');
    expect(stepStatusTextClass('pending')).toContain('muted-foreground');
  });
});
