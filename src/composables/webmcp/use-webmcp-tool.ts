import { inject, toValue, watch, type InjectionKey, type MaybeRefOrGetter, type Ref } from 'vue';
import type { z } from 'zod';
import { useTabActive } from '../use-tab-lifecycle';
import type { WebMcpRuntime, WebMcpToolSpec } from './runtime';

export const webMcpRuntimeKey: InjectionKey<Readonly<Ref<WebMcpRuntime | null>>> = Symbol('webmcp');

export function useWebMcpRuntime() {
  return inject(webMcpRuntimeKey, null);
}

interface ToolOptions {
  scope?: 'page' | 'app';
  enabled?: MaybeRefOrGetter<boolean>;
  accessScope?: () => string | null;
  runtime?: WebMcpRuntime;
}

export function useWebMcpTools<S extends z.ZodObject>(
  specs: readonly WebMcpToolSpec<S>[],
  options: ToolOptions = {},
) {
  const provided = options.runtime ?? useWebMcpRuntime();
  if (!provided) return;
  const active = options.scope === 'app' ? null : useTabActive();
  const scope = () => {
    if (active?.value === false || !toValue(options.enabled ?? true)) return null;
    return options.accessScope ? options.accessScope() : '';
  };
  // AI modified: revoke stale callbacks even if the next identity can access the same tools.
  watch(
    [() => toValue(provided), scope],
    ([runtime, identity], _, onCleanup) => {
      if (!runtime || identity === null) return;
      for (const spec of specs) {
        onCleanup(
          runtime.register({
            ...spec,
            execute(input, call) {
              if (scope() !== identity || toValue(provided) !== runtime)
                throw Object.assign(new Error('Tool access has changed.'), { code: 'FORBIDDEN' });
              return spec.execute(input, call);
            },
          }),
        );
      }
    },
    { immediate: true, flush: 'sync' },
  );
}

export function useWebMcpTool<S extends z.ZodObject>(
  spec: WebMcpToolSpec<S>,
  options?: ToolOptions,
) {
  useWebMcpTools([spec], options);
}
