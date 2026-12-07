import type { z } from 'zod';
import { computed, shallowReactive } from 'vue';
import type { WebMcpClient, WebMcpModelContext, WebMcpRegisteredTool } from '@/types/webmcp';
import { registerNativeTool } from './adapter';
import { toolError, toolSuccess, webMcpInputSchema } from './schema';
import { reportClientError } from '../use-error-reporter';

export interface WebMcpToolSpec<S extends z.ZodObject> {
  name: string;
  description: string;
  inputSchema: S;
  annotations?: WebMcpRegisteredTool['annotations'];
  execute(input: z.output<S>, context: { signal: AbortSignal; client?: WebMcpClient }): unknown;
}

export function createWebMcpRuntime(context: WebMcpModelContext | null) {
  const registrations = shallowReactive(new Map<string, () => void>());
  function register<S extends z.ZodObject>(spec: WebMcpToolSpec<S>) {
    if (!context) return () => {};
    const inputSchema = webMcpInputSchema(spec.inputSchema);
    const previous = registrations.get(spec.name);
    if (previous) {
      reportClientError('Replacing a registered tool', 'webmcp.register', spec.name);
      previous();
    }
    const controller = new AbortController();
    function dispose() {
      if (controller.signal.aborted) return;
      registrations.delete(spec.name);
      controller.abort();
    }
    registrations.set(spec.name, dispose);
    registerNativeTool(
      context,
      {
        name: spec.name,
        description: spec.description,
        inputSchema,
        annotations: spec.annotations,
        async execute(rawInput, client) {
          const signal = client?.signal
            ? AbortSignal.any([controller.signal, client.signal])
            : controller.signal;
          try {
            signal.throwIfAborted();
            const input = spec.inputSchema.safeParse(rawInput === undefined ? {} : rawInput);
            if (!input.success)
              return toolError(
                'INVALID_INPUT',
                input.error.issues
                  .map((issue) => issue.path.join('.') + ' ' + issue.message)
                  .join(', '),
              );
            const payload = await spec.execute(input.data, { signal, client });
            // AI modified: a late response must never escape after lock, sign-out or revocation.
            signal.throwIfAborted();
            return toolSuccess(payload);
          } catch (error) {
            if (controller.signal.aborted)
              return toolError('TOOL_UNREGISTERED', 'Tool is no longer available.');
            if (signal.aborted) return toolError('CANCELLED', 'Tool call was cancelled.');
            const code =
              error instanceof Error && 'code' in error && typeof error.code === 'string'
                ? error.code
                : 'TOOL_FAILED';
            return toolError(
              code,
              error instanceof Error ? error.message : 'Tool execution failed.',
            );
          }
        },
      },
      controller.signal,
      dispose,
    );
    return dispose;
  }
  return {
    register,
    registeredNames: computed(() => [...registrations.keys()]),
    dispose() {
      for (const dispose of registrations.values()) dispose();
    },
  };
}
export type WebMcpRuntime = ReturnType<typeof createWebMcpRuntime>;
