import type { Ref } from 'vue';
import type { Router } from 'vue-router';
import type { z } from 'zod';
import type { Session } from '@/auth/session';
import type { QueryRuntime } from '@/query/runtime';
import type { DisplayPreferences } from '@/composables/use-display-preferences';
import type { WebMcpRuntime, WebMcpToolSpec } from '@/composables/webmcp/runtime';
import { useWebMcpTool } from '@/composables/webmcp/use-webmcp-tool';
import { pageRoutes } from '@/router/page-meta';

export interface WebMcpDependencies {
  session: Session;
  router: Router;
  queryRuntime: QueryRuntime;
  preferences: DisplayPreferences;
  locked: Readonly<Ref<boolean>>;
  webMcp: WebMcpRuntime;
}

export function createToolContext(deps: WebMcpDependencies) {
  const { session, locked, queryRuntime } = deps;
  function accessScope(page: string) {
    if (locked.value) return null;
    const identity = session.identity.value;
    if (page === 'public') return identity?.context ?? '';
    if (!identity || session.account.value?.mustChangePassword) return null;
    const route = pageRoutes.find((entry) => entry.name === page);
    return route && session.can(route.meta.permission) ? identity.context : null;
  }

  function expose<S extends z.ZodObject>(page: string, tool: WebMcpToolSpec<S>) {
    useWebMcpTool(tool, {
      scope: 'app',
      runtime: deps.webMcp,
      accessScope: () => accessScope(page),
    });
  }

  let concurrentRead = 0;
  function read<T>(
    key: readonly unknown[],
    signal: AbortSignal,
    request: (signal: AbortSignal) => Promise<T>,
  ) {
    signal.throwIfAborted();
    if (!queryRuntime.identity.value || queryRuntime.identity.value.context !== key[0]) {
      throw Object.assign(new Error('Session has changed.'), { code: 'UNAUTHENTICATED' });
    }
    // AI modified: a cancelled concurrent call must not abort another caller's HTTP request.
    const queryKey =
      queryRuntime.client.getQueryState(key)?.fetchStatus === 'fetching'
        ? [...key, ++concurrentRead]
        : key;
    return queryRuntime.client.fetchQuery({
      queryKey,
      staleTime: 0,
      gcTime: 0,
      retry: false,
      networkMode: 'always',
      queryFn: ({ signal: querySignal }) => request(AbortSignal.any([signal, querySignal])),
    });
  }
  return { ...deps, expose, read };
}
export type ToolContext = ReturnType<typeof createToolContext>;
