import { z } from 'zod';

interface CallContext {
  signal: AbortSignal;
  operationId?: string;
  runId?: string;
}
type ToolRisk = 'read' | 'ui' | 'write';
export interface AssistantTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  risk: ToolRisk;
  preview?: (args: unknown, signal: AbortSignal) => Promise<string>;
  execute: (args: unknown, context: CallContext) => Promise<unknown>;
}
interface ToolSpec<S extends z.ZodObject> {
  name: string;
  description: string;
  inputSchema: S;
  risk?: ToolRisk;
  canUse?(): boolean;
  preview?(input: z.output<S>, signal: AbortSignal): Promise<string>;
  execute(input: z.output<S>, context: CallContext): unknown;
}

// AI modified: keep the catalog local to one assistant and recheck access even for cached callbacks.
export function createToolRegistry() {
  const tools = new Map<string, { tool: AssistantTool; allowed: () => boolean }>();
  function register<S extends z.ZodObject>(spec: ToolSpec<S>) {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(spec.name) || tools.has(spec.name))
      throw new Error('Invalid or duplicate tool name: ' + spec.name);
    const parameters = z.toJSONSchema(spec.inputSchema, { io: 'input' });
    delete parameters.$schema;
    const controller = new AbortController();
    const allowed = () => !controller.signal.aborted && (spec.canUse?.() ?? true);
    function check(signal: AbortSignal) {
      signal.throwIfAborted();
      if (!allowed()) throw new Error('TOOL_UNAVAILABLE');
    }
    const risk = spec.risk ?? 'read';
    const tool: AssistantTool = {
      name: spec.name,
      description: spec.description,
      risk,
      parameters,
      preview: spec.preview
        ? async (args, signal) => {
            const active = AbortSignal.any([signal, controller.signal]);
            check(active);
            const preview = await spec.preview!(spec.inputSchema.parse(args), active);
            check(active);
            return preview;
          }
        : undefined,
      async execute(args, call) {
        const signal = AbortSignal.any([call.signal, controller.signal]);
        check(signal);
        if (risk === 'write' && (!call.operationId || !call.runId || !spec.preview))
          throw new Error('Confirmation required');
        const output: unknown = await spec.execute(spec.inputSchema.parse(args), {
          ...call,
          signal,
        });
        check(signal);
        return output;
      },
    };
    tools.set(spec.name, { tool, allowed });
    return () => {
      if (controller.signal.aborted) return;
      tools.delete(spec.name);
      controller.abort();
    };
  }
  return {
    register,
    available(mode: 'read' | 'execute') {
      return [...tools.values()]
        .filter(({ tool, allowed }) => allowed() && (mode === 'execute' || tool.risk !== 'write'))
        .map(({ tool }) => tool);
    },
  };
}
export type ToolRegistry = ReturnType<typeof createToolRegistry>;
