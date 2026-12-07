import { expect, test, vi } from 'vite-plus/test';
import { z } from 'zod';
import type { WebMcpRegisteredTool, WebMcpRegistrationHandle } from '@/types/webmcp';
import { resolveModelContext } from './adapter';
import { createWebMcpRuntime } from './runtime';

const spec = {
  name: 'count',
  description: 'Count rows',
  inputSchema: z.strictObject({ count: z.int().min(1).default(3) }),
  execute: ({ count }: { count: number }) => ({ count }),
};
test('prefers the document host and falls back to a navigator or no host', () => {
  const doc = { modelContext: { registerTool: vi.fn() } };
  const nav = { modelContext: { registerTool: vi.fn() } };
  expect(resolveModelContext({ doc, nav })).toBe(doc.modelContext);
  expect(resolveModelContext({ doc: {}, nav })).toBe(nav.modelContext);
  expect(resolveModelContext({ doc: null, nav: null })).toBeNull();
});

test('publishes the input contract, validates defaults, replaces tools and rejects stale callbacks', async () => {
  const tools: WebMcpRegisteredTool[] = [];
  const unregisterTool = vi.fn();
  const runtime = createWebMcpRuntime({
    registerTool(tool) {
      tools.push(tool);
    },
    unregisterTool,
  });
  const oldDispose = runtime.register(spec);
  const first = tools[0]!;
  expect(first.inputSchema).toMatchObject({
    type: 'object',
    properties: { count: { type: 'integer', default: 3 } },
    additionalProperties: false,
  });
  expect(first.inputSchema).not.toHaveProperty('$schema');
  expect(await first.execute({})).toMatchObject({ structuredContent: { count: 3 } });
  expect((await first.execute({ count: 0 })).content[0]?.text).toContain('INVALID_INPUT');
  runtime.register({
    ...spec,
    execute() {
      throw new Error('Unavailable');
    },
  });
  oldDispose();
  expect(runtime.registeredNames.value).toEqual(['count']);
  expect((await first.execute({})).content[0]?.text).toContain('TOOL_UNREGISTERED');
  expect((await tools[1]!.execute({})).content[0]?.text).toContain('Unavailable');
  const caller = new AbortController();
  caller.abort();
  expect((await tools[1]!.execute({}, { signal: caller.signal })).content[0]?.text).toContain(
    'CANCELLED',
  );
  runtime.dispose();
  expect(unregisterTool).toHaveBeenCalledTimes(2);
  expect(runtime.registeredNames.value).toEqual([]);
});

test('settles a late registration handle and contains rejected or throwing hosts', async () => {
  let complete!: (handle: WebMcpRegistrationHandle) => void;
  const pending = new Promise<WebMcpRegistrationHandle>((resolve) => {
    complete = resolve;
  });
  const unregister = vi.fn();
  const runtime = createWebMcpRuntime({ registerTool: () => pending });
  runtime.register(spec)();
  complete({ unregister });
  await pending;
  expect(unregister).toHaveBeenCalledOnce();
  for (const registerTool of [
    () => {
      throw new Error('Denied');
    },
    () => Promise.reject(new Error('Denied')),
  ]) {
    const denied = createWebMcpRuntime({ registerTool });
    denied.register(spec);
    await Promise.resolve();
    expect(denied.registeredNames.value).toEqual([]);
  }
});

test('unregisters an async Promise<void> registration after it settles when aborted while pending', async () => {
  let resolveVoid!: () => void;
  const pendingVoid = new Promise<void>((resolve) => {
    resolveVoid = resolve;
  });
  const unregisterTool = vi.fn();
  const runtime = createWebMcpRuntime({
    registerTool: () => pendingVoid,
    unregisterTool,
  });
  const dispose = runtime.register(spec);
  dispose();
  expect(unregisterTool).not.toHaveBeenCalled();
  resolveVoid();
  await pendingVoid;
  expect(unregisterTool).toHaveBeenCalledTimes(1);
  expect(unregisterTool).toHaveBeenCalledWith(spec.name);
});
