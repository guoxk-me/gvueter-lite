import { afterEach, expect, test, vi } from 'vite-plus/test';
import { effectScope, watch } from 'vue';
import { checkpoint, completeTurn, type AiEvent } from '@/api/ai';
import { useAgentChat } from './use-agent-chat';

vi.mock('@/api/ai', () => ({ completeTurn: vi.fn(), checkpoint: vi.fn() }));

function startTask(events: AiEvent[], controller = new AbortController()) {
  const scope = effectScope();
  const chat = scope.run(useAgentChat)!;
  const execute = vi.fn();
  const approve = vi.fn();
  vi.mocked(completeTurn).mockImplementationOnce(async (_id, _turn, _signal, receive) => {
    for (const event of events) receive(event);
  });
  const completion = chat
    .runAssistant(
      {
        run: {
          id: 'run',
          conversationId: 'chat',
          mode: 'execute',
          goal: 'move',
          title: 'move',
          summary: '',
          steps: [],
          tags: [],
          tools: [],
          status: 'running',
          startedAt: '',
        },
        page: () => ({ name: '', title: '', path: '/' }),
        signal: controller.signal,
        phase: vi.fn(),
        tools: () => [
          {
            name: 'move',
            risk: 'write',
            description: 'Move',
            parameters: {},
            execute,
            preview: async () => 'move',
          },
        ],
        approve,
      },
      'move',
    )
    .finally(() => scope.stop());
  return { completion, execute, approve, replies: chat.replies };
}

const call = { name: 'move', callId: 'one', arguments: { id: '1' } };
const write = { ...call, approvalId: 'approve-one' };
const done: AiEvent = { event: 'done', payload: { finish: 'tool-calls' } };

afterEach(() => vi.resetAllMocks());

// AI modified: malformed or incomplete SDK turns must never reach business tools.
test.each<{ reason: string; events: AiEvent[]; error: string }>([
  {
    reason: 'a write without an SDK approval request',
    events: [{ event: 'tool-call', payload: call }, done],
    error: 'TOOL_UNAVAILABLE',
  },
  {
    reason: 'an interrupted stream after a proposal',
    events: [{ event: 'tool-call', payload: write }],
    error: 'STREAM_INTERRUPTED',
  },
  {
    reason: 'multiple calls with the same approval ID',
    events: [
      { event: 'tool-call', payload: write },
      { event: 'tool-call', payload: { ...write, callId: 'two' } },
      done,
    ],
    error: 'INVALID_STREAM',
  },
])('blocks $reason', async ({ events, error }) => {
  const { completion, execute, approve } = startTask(events);
  await expect(completion).rejects.toThrow(error);
  expect(approve).not.toHaveBeenCalled();
  expect(checkpoint).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
  expect(completeTurn).toHaveBeenCalledTimes(1);
});

test('a model limit preserves the partial answer and prevents an automatic follow-up', async () => {
  const { completion, replies } = startTask([
    { event: 'text-delta', payload: { text: '已查询' } },
    { event: 'done', payload: { finish: 'limit' } },
  ]);
  await expect(completion).resolves.toBe('limit');
  expect(replies.value).toEqual([{ text: '已查询', streaming: false }]);
  expect(completeTurn).toHaveBeenCalledTimes(1);
});

// AI modified: even one coalesced network chunk should yield a readable prefix and a complete final answer.
test('paces a buffered response without splitting Unicode characters', async () => {
  const text = '🌍你好，已查询到 12 位成员。';
  const { completion, replies } = startTask([
    { event: 'text-delta', payload: { text } },
    { event: 'done', payload: { finish: 'stop' } },
  ]);
  const prefixes: string[] = [];
  const unsubscribe = watch(replies, ([reply]) => {
    if (reply?.streaming) prefixes.push(reply.text);
  });
  await expect(completion).resolves.toBe('stop');
  unsubscribe();
  expect(prefixes.length).toBeGreaterThan(1);
  expect(prefixes[0]).toMatch(/^🌍/);
  expect(prefixes.every((prefix) => text.startsWith(prefix))).toBe(true);
  expect(replies.value).toEqual([{ text, streaming: false }]);
});

test('aborting a buffered reply discards queued text before any tool approval', async () => {
  const controller = new AbortController();
  const { completion, replies, approve, execute } = startTask(
    [
      { event: 'text-delta', payload: { text: '请确认调动成员并发送通知。' } },
      { event: 'tool-call', payload: write },
      done,
    ],
    controller,
  );
  const unsubscribe = watch(replies, ([reply]) => {
    if (reply?.streaming) controller.abort();
  });
  await expect(completion).rejects.toMatchObject({ name: 'AbortError' });
  unsubscribe();
  expect(replies.value[0]?.text).not.toContain('发送通知');
  expect(approve).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
});
