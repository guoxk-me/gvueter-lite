import { expect, test, vi } from 'vite-plus/test';
import { z } from 'zod';
import { createToolRegistry } from '@/composables/agent-tools/registry';
import { approvalKey, operationIdFor } from '@/composables/agent-tools/approval';
import { readEventStream } from '@/api/client';
import { executeBatch, safeOutput, type ToolSession } from './tool-execution';

test('the in-app catalog works without a WebMCP host and revokes previously obtained callbacks', async () => {
  const registry = createToolRegistry();
  const spec = {
    name: 'find',
    description: 'Find',
    inputSchema: z.strictObject({ id: z.string() }),
    execute: vi.fn(),
  };
  const revoke = registry.register(spec);
  const tool = registry.available('read')[0]!;
  await expect(tool.execute({ id: 1 }, { signal: new AbortController().signal })).rejects.toThrow();
  revoke();
  await expect(
    tool.execute({ id: '1' }, { signal: new AbortController().signal }),
  ).rejects.toThrow();
  expect(spec.execute).not.toHaveBeenCalled();
});
test('a revoked permission invalidates a cached tool and removes it from discovery', async () => {
  const registry = createToolRegistry();
  let allowed = true;
  const execute = vi.fn();
  registry.register({
    name: 'orders',
    description: 'query',
    inputSchema: z.strictObject({}),
    execute,
    canUse: () => allowed,
  });
  const tool = registry.available('read')[0]!;
  allowed = false;
  expect(registry.available('execute')).toEqual([]);
  await expect(tool.execute({}, { signal: new AbortController().signal })).rejects.toThrow(
    'TOOL_UNAVAILABLE',
  );
  expect(execute).not.toHaveBeenCalled();
});
test('read-only mode cannot access an assistant write', () => {
  const tools = createToolRegistry();
  tools.register({
    name: 'write',
    description: 'write',
    risk: 'write',
    inputSchema: z.strictObject({}),
    preview: async () => '',
    execute: vi.fn(),
  });

  expect(tools.available('read')).toHaveLength(0);
  expect(tools.available('execute')).toHaveLength(1);
});
test('consent survives JSONB key ordering, but cannot be reused for a changed recipient', async () => {
  const key = await approvalKey('notice', { content: 'abc', target: ['1'] });
  expect(await approvalKey('notice', { target: ['1'], content: 'abc' })).toEqual(key);
  expect(await approvalKey('notice', { target: ['2'], content: 'abc' })).not.toEqual(key);
  const id = await operationIdFor('task', 'call');
  expect(z.uuidv4().parse(id)).toBe(await operationIdFor('task', 'call'));
  expect(await operationIdFor('next', 'call')).not.toEqual(id);
});
test('a resumed write checks the approval against the current inputs before invoking the tool', async () => {
  const execute = vi.fn(),
    approve = vi.fn();
  const session: ToolSession = {
    run: {
      id: 'run',
      conversationId: 'chat',
      goal: 'move',
      status: 'waiting',
      title: 'test',
      mode: 'execute',
      summary: '',
      startedAt: '',
      tags: [],
      tools: [],
      steps: [
        {
          toolName: 'move',
          callId: 'call',
          status: 'approved',
          approvedAt: 'today',
          operationId: await operationIdFor('run', 'call'),
          approvalKey: await approvalKey('move', { id: '1' }),
          arguments: { id: '2' },
          risk: 'write',
        },
      ],
    },
    signal: new AbortController().signal,
    tools: () => [{ name: 'move', description: 'Move', parameters: {}, risk: 'write', execute }],
    approve,
    phase: vi.fn(),
  };
  await expect(executeBatch(session, session.run.steps)).rejects.toThrow('APPROVAL_CHANGED');
  expect(execute).not.toHaveBeenCalled();
  expect(approve).not.toHaveBeenCalled();
});
test('user tool output omits arbitrary extra fields and sensitive nested metadata', () => {
  expect(
    safeOutput({
      records: [
        {
          id: '1',
          displayName: 'Lin',
          username: 'lin',
          roleId: 'operator',
          mobile: '1',
          email: 'x',
          secretField: 'x',
          unknown: 'x',
        },
      ],
      detail: { cookie: 'x' },
    }),
  ).toEqual({
    payload: { records: [{ id: '1', displayName: 'Lin', username: 'lin', roleId: 'operator' }] },
  });
});
test('SSE survives multibyte boundaries, CRLF and multiple frames', async () => {
  const bytes = new TextEncoder().encode(
    'event: text-delta\r\ndata: {"text":"调动"}\r\n\r\nevent: error\ndata: {"code":"AI_LIMIT"}\n\n',
  );
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  });
  const receive = vi.fn();
  await readEventStream(stream, receive);
  expect(receive.mock.calls).toEqual([
    ['text-delta', { text: '调动' }],
    ['error', { code: 'AI_LIMIT' }],
  ]);
});
