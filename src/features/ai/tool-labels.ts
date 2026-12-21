const KNOWN_TOOL_NAMES = new Set([
  'gvueter_list_users',
  'gvueter_list_roles',
  'gvueter_filter_users',
  'gvueter_prepare_user',
  'gvueter_navigate_to_page',
  'ai_search_history',
  'ai_get_run',
]);

export function formatToolLabel(name: string, translate: (key: string) => string): string {
  if (KNOWN_TOOL_NAMES.has(name)) {
    return translate(`shell.ai.toolNames.${name}`);
  }
  return name.replace(/^(?:gvueter|ai)_/, '').replaceAll('_', ' ');
}

export function runStatusBadgeClass(status: string): string {
  switch (status) {
    case 'completed':
    case 'succeeded':
      return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'failed':
    case 'rejected':
      return 'border-destructive/25 bg-destructive/10 text-destructive';
    case 'running':
    case 'waiting':
    case 'approved':
      return 'border-primary/25 bg-primary/10 text-primary';
    case 'interrupted':
    case 'limit':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    default:
      return 'border-border bg-secondary text-muted-foreground';
  }
}

export function stepStatusTextClass(status: string): string {
  switch (status) {
    case 'succeeded':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'failed':
    case 'rejected':
      return 'text-destructive';
    case 'approved':
      return 'text-primary';
    default:
      return 'text-muted-foreground';
  }
}
