import { expect, test } from 'vite-plus/test';
import type { AiRun, AiStep, ConversationDetail } from '@/api/ai';
import { buildRunTimeline } from './timeline';

function makeStep(overrides: Partial<AiStep> & Pick<AiStep, 'callId' | 'toolName'>): AiStep {
  return {
    arguments: {},
    risk: 'read',
    status: 'succeeded',
    finishedAt: '2026-12-22T00:00:00Z',
    ...overrides,
  };
}

function makeRun(steps: AiStep[], status = 'completed'): AiRun {
  return {
    id: 'run-1',
    conversationId: 'conv-1',
    mode: 'execute',
    goal: '检查用户',
    title: '检查用户',
    status,
    summary: '',
    tags: [],
    startedAt: '2026-12-22T00:00:00Z',
    steps,
    tools: steps.map((step) => step.toolName),
  };
}

test('interleaves saved assistant messages and tool batches chronologically using toolCallIds', () => {
  const s1 = makeStep({ callId: 'c1', toolName: 'gvueter_list_users' });
  const s2 = makeStep({ callId: 'c2', toolName: 'gvueter_navigate_to_page', risk: 'ui' });
  const run = makeRun([s1, s2]);
  const messages: ConversationDetail['messages'] = [
    { role: 'user', content: '检查用户', runId: 'run-1' },
    { role: 'assistant', content: '我先为你查一下用户。', runId: 'run-1', toolCallIds: ['c1'] },
    {
      role: 'assistant',
      content: '找到 1 位用户，正在打开列表。',
      runId: 'run-1',
      toolCallIds: ['c2'],
    },
    { role: 'assistant', content: '已为你打开筛选后的用户列表。', runId: 'run-1' },
  ];

  const blocks = buildRunTimeline(run, messages);
  expect(blocks.map((block) => block.kind)).toEqual(['text', 'steps', 'text', 'steps', 'text']);
  expect(blocks[0]).toMatchObject({ kind: 'text', text: '我先为你查一下用户。', isFinal: false });
  expect(blocks[1]).toMatchObject({ kind: 'steps', steps: [s1] });
  expect(blocks[2]).toMatchObject({
    kind: 'text',
    text: '找到 1 位用户，正在打开列表。',
    isFinal: false,
  });
  expect(blocks[3]).toMatchObject({ kind: 'steps', steps: [s2] });
  expect(blocks[4]).toMatchObject({
    kind: 'text',
    text: '已为你打开筛选后的用户列表。',
    isFinal: true,
  });
});

test('emits revision feedback note right after a rejected approval batch', () => {
  const rejected = makeStep({
    callId: 'w1',
    toolName: 'gvueter_prepare_user',
    risk: 'write',
    status: 'rejected',
    resultSummary: { rejected: true, reason: '改为林微' },
  });
  const approved = makeStep({
    callId: 'w2',
    toolName: 'gvueter_prepare_user',
    risk: 'write',
    status: 'succeeded',
  });
  const run = makeRun([rejected, approved]);
  const messages: ConversationDetail['messages'] = [
    { role: 'assistant', content: '方案已准备。', runId: 'run-1', toolCallIds: ['w1'] },
    { role: 'assistant', content: '已按要求调整目标用户。', runId: 'run-1', toolCallIds: ['w2'] },
    { role: 'assistant', content: '用户草稿已就绪。', runId: 'run-1' },
  ];

  const blocks = buildRunTimeline(run, messages);
  expect(blocks.map((block) => block.kind)).toEqual([
    'text',
    'steps',
    'revision',
    'text',
    'steps',
    'text',
  ]);
  expect(blocks[2]).toMatchObject({ kind: 'revision', reason: '改为林微' });
  expect(blocks[5]).toMatchObject({ kind: 'text', text: '用户草稿已就绪。', isFinal: true });
});

test('preserves frozen partial text when a streaming run is stopped', () => {
  const run = makeRun([], 'cancelled');
  const blocks = buildRunTimeline(run, [], undefined, [
    { kind: 'text', text: '这是停止前已生成的两段内容。', streaming: false },
  ]);
  expect(blocks).toEqual([
    {
      kind: 'text',
      key: 'run-1:live-text:0',
      text: '这是停止前已生成的两段内容。',
      streaming: false,
      isFinal: true,
    },
  ]);
});

test('keeps legacy steps before final reply when saved messages omit toolCallIds', () => {
  const s1 = makeStep({ callId: 'legacy-1', toolName: 'gvueter_list_users' });
  const run = makeRun([s1]);
  const messages: ConversationDetail['messages'] = [
    { role: 'assistant', content: '近 30 天阅读量增长 24%。', runId: 'run-1' },
  ];

  const blocks = buildRunTimeline(run, messages);
  expect(blocks.map((block) => block.kind)).toEqual(['steps', 'text']);
  expect(blocks[1]).toMatchObject({ kind: 'text', isFinal: true });
});

test('merges adjacent tool-only rounds without interleaved prose into one step timeline', () => {
  const s1 = makeStep({ callId: 'c1', toolName: 'gvueter_list_users' });
  const s2 = makeStep({ callId: 'c2', toolName: 'gvueter_navigate_to_page', risk: 'ui' });
  const run = makeRun([s1, s2]);
  const messages: ConversationDetail['messages'] = [
    { role: 'assistant', content: '', runId: 'run-1', toolCallIds: ['c1'] },
    { role: 'assistant', content: '', runId: 'run-1', toolCallIds: ['c2'] },
    { role: 'assistant', content: '已打开待更新用户列表', runId: 'run-1' },
  ];

  const blocks = buildRunTimeline(run, messages);
  expect(blocks.map((block) => block.kind)).toEqual(['steps', 'text']);
  expect(blocks[0]).toMatchObject({ kind: 'steps', steps: [s1, s2] });
  expect(blocks[1]).toMatchObject({ kind: 'text', text: '已打开待更新用户列表', isFinal: true });
});

test('keeps only the unsaved tail when a reload follows an interrupted tool batch', () => {
  const step = makeStep({ callId: 'first', toolName: 'gvueter_list_users' });
  const blocks = buildRunTimeline(
    makeRun([step], 'interrupted'),
    [{ role: 'assistant', content: '先查询用户', runId: 'run-1', toolCallIds: ['first'] }],
    undefined,
    [
      { kind: 'text', text: '先查询用户', streaming: false },
      { kind: 'steps', callIds: ['first'] },
      { kind: 'text', text: '找到', streaming: false },
    ],
  );
  expect(blocks.map((block) => (block.kind === 'text' ? block.text : block.kind))).toEqual([
    '先查询用户',
    'steps',
    '找到',
  ]);
});
