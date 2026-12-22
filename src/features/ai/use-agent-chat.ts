import { computed } from 'vue';
import { useChat } from '@ai-sdk/vue';
import { lastAssistantMessageIsCompleteWithToolCalls, type UIMessageChunk } from 'ai';
import { completeTurn, type AiStep, type Turn } from '@/api/ai';
import { getCurrentLocale } from '@/locales';
import type { LiveTurnBlock } from './timeline';
import { executeBatch, type ToolSession } from './tool-execution';

interface Session extends ToolSession {
  page: () => Turn['page'];
}
interface ActiveTask {
  session: Session;
  input: Turn['input'];
  rounds: number;
  finish?: 'stop' | 'limit';
}

// AI modified: send the first text immediately, then pace network bursts without accumulating a long playback delay.
function textStream(signal: AbortSignal, emit: (text: string) => void) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pending: string[] = [];
  let timer: number | undefined;
  let onDrained: (() => void) | undefined;
  let remainingFrames = 8;

  function reveal() {
    timer = undefined;
    if (!pending.length || signal.aborted) return;
    const count =
      motion.matches || document.hidden
        ? pending.length
        : Math.ceil(pending.length / remainingFrames);
    emit(pending.splice(0, count).join(''));
    // Catch up within eight ticks after the final event, even for a single buffered response.
    if (onDrained) {
      remainingFrames = Math.max(1, remainingFrames - 1);
      if (!pending.length) return onDrained();
    }
    timer = window.setTimeout(reveal, 28);
  }
  function dispose() {
    window.clearTimeout(timer);
    pending.length = 0;
    onDrained?.();
    signal.removeEventListener('abort', dispose);
  }
  signal.addEventListener('abort', dispose, { once: true });
  return {
    append(text: string) {
      if (!pending.length && (motion.matches || document.hidden)) return emit(text);
      for (const character of text) pending.push(character);
      if (timer === undefined) reveal();
    },
    finish() {
      if (!pending.length || signal.aborted) return;
      return new Promise<void>((resolve) => {
        onDrained = resolve;
      });
    },
    dispose,
  };
}

// AI modified: adapt the authenticated gateway stream to SDK messages. No client transcript is trusted by the server.
async function streamStep(
  task: ActiveTask,
  signal: AbortSignal,
  send: (chunk: UIMessageChunk) => void,
) {
  const { session, input } = task;
  const { run } = session;
  signal.throwIfAborted();
  if (++task.rounds > 100) throw new Error('AI_LIMIT');
  session.phase('streaming');
  const tools = session
    .tools()
    .filter((tool) => run.mode === 'execute' || tool.risk !== 'write')
    .map(({ name, risk, description, parameters }) => ({ name, risk, description, parameters }));
  const textId = String(task.rounds);
  const steps: AiStep[] = [];
  const callIds = new Set(run.steps.map((step) => step.callId));
  const approvals = new Map<string, string>();
  let finish = '';
  let hasText = false;
  send({ type: 'start-step' });
  const output = textStream(signal, (delta) => send({ type: 'text-delta', id: textId, delta }));
  try {
    await completeTurn(
      run.conversationId,
      {
        input,
        mode: run.mode,
        runId: run.id,
        language: getCurrentLocale(),
        tools,
        page: session.page(),
      },
      signal,
      ({ event, payload }) => {
        if (finish || (event === 'run' && payload.runId !== run.id))
          throw new Error('INVALID_STREAM');
        if (event === 'error') throw new Error(payload.code);
        if (event === 'text-delta' && payload.text) {
          if (!hasText) send({ type: 'text-start', id: textId });
          hasText = true;
          output.append(payload.text);
        }
        if (event === 'tool-call') {
          const tool = tools.find((candidate) => candidate.name === payload.name);
          if (!tool || (tool.risk === 'write') !== Boolean(payload.approvalId))
            throw new Error('TOOL_UNAVAILABLE');
          if (steps.length >= 32 || callIds.has(payload.callId)) throw new Error('INVALID_STREAM');
          callIds.add(payload.callId);
          if (payload.approvalId) {
            if ([...approvals.values()].includes(payload.approvalId))
              throw new Error('INVALID_STREAM');
            approvals.set(payload.callId, payload.approvalId);
          }
          steps.push({
            callId: payload.callId,
            toolName: tool.name,
            risk: tool.risk,
            arguments: payload.arguments,
            status: 'pending',
          });
        }
        if (event === 'done') finish = payload.finish;
      },
    );
    await output.finish();
  } finally {
    output.dispose();
  }
  signal.throwIfAborted();
  if (hasText) send({ type: 'text-end', id: textId });
  if (finish === 'tool-calls' && steps.length) {
    // The SDK may continue only after the whole batch, including approval and durable receipts.
    run.steps.push(...steps);
    for (const step of steps) {
      send({
        type: 'tool-input-available',
        toolCallId: step.callId,
        toolName: step.toolName,
        input: step.arguments,
        dynamic: true,
      });
      const approvalId = approvals.get(step.callId);
      if (approvalId) send({ type: 'tool-approval-request', approvalId, toolCallId: step.callId });
    }
    await executeBatch(
      {
        ...session,
        signal,
        async approve(proposals) {
          const decision = await session.approve(proposals);
          signal.throwIfAborted();
          for (const approvalId of approvals.values())
            send({ type: 'tool-approval-response', approvalId, ...decision });
          return decision;
        },
      },
      // Update through Vue's run so step progress is visible before the transcript refresh.
      run.steps.slice(-steps.length),
    );
    for (const step of steps) {
      send({
        type: 'tool-output-available',
        toolCallId: step.callId,
        output: step.resultSummary,
        dynamic: true,
      });
    }
    task.input = { kind: 'tool-results', results: [] };
  } else if (!steps.length && (finish === 'stop' || finish === 'limit')) {
    task.finish = finish;
  } else throw new Error('STREAM_INTERRUPTED');
  send({ type: 'finish-step' });
  send({
    type: 'finish',
    finishReason: finish === 'limit' ? 'length' : steps.length ? 'tool-calls' : 'stop',
  });
}

export function useAgentChat() {
  let active: ActiveTask | undefined;
  const chat = useChat({
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    transport: {
      async sendMessages({ abortSignal }) {
        const task = active;
        if (!task) throw new Error('NO_ACTIVE_TASK');
        const signal = abortSignal
          ? AbortSignal.any([abortSignal, task.session.signal])
          : task.session.signal;
        return new ReadableStream<UIMessageChunk>({
          async start(controller) {
            await streamStep(task, signal, (chunk) => controller.enqueue(chunk));
            controller.close();
          },
        });
      },
      // Resume uses the stored approvals and results, never a replay of a partial stream.
      async reconnectToStream() {
        return null;
      },
    },
  });
  // Preserve exact chronological interleaving of assistant text and tool batches while streaming.
  const liveBlocks = computed<LiveTurnBlock[]>(() => {
    const blocks: LiveTurnBlock[] = [];
    for (const message of chat.messages.value) {
      if (message.role !== 'assistant') continue;
      for (const part of message.parts) {
        if (part.type === 'text' && part.text) {
          blocks.push({ kind: 'text', text: part.text, streaming: part.state === 'streaming' });
        } else if ('toolCallId' in part && typeof part.toolCallId === 'string') {
          const previous = blocks.at(-1);
          if (previous?.kind === 'steps') {
            if (!previous.callIds.includes(part.toolCallId)) previous.callIds.push(part.toolCallId);
          } else {
            blocks.push({ kind: 'steps', callIds: [part.toolCallId] });
          }
        }
      }
    }
    return blocks;
  });
  const replies = computed(() =>
    liveBlocks.value.flatMap((block) =>
      block.kind === 'text' ? [{ text: block.text, streaming: block.streaming }] : [],
    ),
  );
  function snapshotFrozenBlocks(): LiveTurnBlock[] {
    return liveBlocks.value.map((block) =>
      block.kind === 'text'
        ? { ...block, streaming: false }
        : { ...block, callIds: [...block.callIds] },
    );
  }
  function reset() {
    chat.messages.value = [];
    chat.clearError();
  }
  async function runAssistant(session: Session, text?: string) {
    if (active) throw new Error('TASK_ACTIVE');
    const task: ActiveTask = {
      session,
      input: text ? { kind: 'user', text } : { kind: 'resume' },
      rounds: 0,
    };
    active = task;
    try {
      const pending = session.run.steps.filter((step) => !step.finishedAt);
      if (pending.length) await executeBatch(session, pending);
      session.signal.throwIfAborted();
      await chat.sendMessage({ text: session.run.goal });
      session.signal.throwIfAborted();
      if (chat.error.value) throw chat.error.value;
      if (!task.finish) throw new Error('STREAM_INTERRUPTED');
      return task.finish;
    } finally {
      active = undefined;
    }
  }
  return { liveBlocks, snapshotFrozenBlocks, replies, runAssistant, reset, stop: chat.stop };
}
