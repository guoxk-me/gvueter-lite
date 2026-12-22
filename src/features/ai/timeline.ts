import type { AiRun, AiStep, ConversationDetail } from '@/api/ai';

export type LiveTurnBlock =
  | { kind: 'text'; text: string; streaming: boolean }
  | { kind: 'steps'; callIds: string[] };

export type RunTimelineBlock =
  | { kind: 'text'; key: string; text: string; streaming: boolean; isFinal: boolean }
  | { kind: 'steps'; key: string; steps: AiStep[] }
  | { kind: 'revision'; key: string; reason: string };

type SavedMessage = ConversationDetail['messages'][number];

function rejectionReason(steps: AiStep[]): string | undefined {
  for (const step of steps) {
    if (step.status !== 'rejected') continue;
    const reason = step.resultSummary?.reason;
    if (typeof reason === 'string' && reason.trim()) return reason.trim();
  }
}

// AI modified: preserve real chronological interleaving between assistant prose and tool batches across live streams and reloads.
export function buildRunTimeline(
  run: AiRun,
  savedMessages: readonly SavedMessage[],
  liveBlocks?: readonly LiveTurnBlock[],
  frozenBlocks?: readonly LiveTurnBlock[],
): RunTimelineBlock[] {
  const stepById = new Map(run.steps.map((step) => [step.callId, step]));
  const placedSteps = new Set<string>();
  const raw: RunTimelineBlock[] = [];
  let seq = 0;

  function appendStepBatch(steps: AiStep[]) {
    if (!steps.length) return;
    const previous = raw.at(-1);
    const reason = rejectionReason(steps);
    // AI modified: merge adjacent tool-only rounds without interleaved prose into one compact activity timeline.
    if (previous?.kind === 'steps') {
      previous.steps.push(...steps);
    } else {
      raw.push({ kind: 'steps', key: `${run.id}:steps:${seq++}`, steps: [...steps] });
    }
    if (reason) raw.push({ kind: 'revision', key: `${run.id}:rev:${seq++}`, reason });
  }

  for (const message of savedMessages) {
    if (message.role !== 'assistant' || message.runId !== run.id) continue;
    if (message.content) {
      raw.push({
        kind: 'text',
        key: `${run.id}:text:${seq++}`,
        text: message.content,
        streaming: false,
        isFinal: false,
      });
    }
    if (message.toolCallIds?.length) {
      const batch: AiStep[] = [];
      for (const callId of message.toolCallIds) {
        if (placedSteps.has(callId)) continue;
        const step = stepById.get(callId);
        if (step) {
          placedSteps.add(callId);
          batch.push(step);
        }
      }
      appendStepBatch(batch);
    }
  }

  // AI modified: a recovered history can already contain the first part of the frozen stream.
  // Use the last saved call as the boundary, even if the model repeats identical prose later.
  let savedThrough = -1;
  frozenBlocks?.forEach((block, index) => {
    if (block.kind === 'steps' && block.callIds.every((id) => placedSteps.has(id)))
      savedThrough = index;
  });
  const ephemeral = liveBlocks?.length ? liveBlocks : frozenBlocks?.slice(savedThrough + 1);
  if (ephemeral?.length) {
    for (const block of ephemeral) {
      if (block.kind === 'text') {
        if (!block.text) continue;
        raw.push({
          kind: 'text',
          key: `${run.id}:live-text:${seq++}`,
          text: block.text,
          streaming: block.streaming,
          isFinal: false,
        });
      } else {
        const batch: AiStep[] = [];
        for (const callId of block.callIds) {
          if (placedSteps.has(callId)) continue;
          const step = stepById.get(callId);
          if (step) {
            placedSteps.add(callId);
            batch.push(step);
          }
        }
        appendStepBatch(batch);
      }
    }
  }

  const remaining = run.steps.filter((step) => !placedSteps.has(step.callId));
  if (remaining.length) {
    const hasStepBlocks = raw.some((item) => item.kind === 'steps');
    let lastTextIndex = -1;
    for (let i = raw.length - 1; i >= 0; i--) {
      if (raw[i]!.kind === 'text') {
        lastTextIndex = i;
        break;
      }
    }
    const stepBlock: RunTimelineBlock = {
      kind: 'steps',
      key: `${run.id}:steps:rest`,
      steps: remaining,
    };
    const reason = rejectionReason(remaining);
    const extra: RunTimelineBlock[] = reason
      ? [stepBlock, { kind: 'revision', key: `${run.id}:rev:rest`, reason }]
      : [stepBlock];
    // AI modified: for legacy history without toolCallIds, keep steps right before the final summary answer.
    if (!hasStepBlocks && lastTextIndex >= 0) {
      raw.splice(lastTextIndex, 0, ...extra);
    } else {
      raw.push(...extra);
    }
  }

  const lastIndex = raw.length - 1;
  for (let i = raw.length - 1; i >= 0; i--) {
    const block = raw[i]!;
    if (block.kind === 'text') {
      if (i === lastIndex && !block.streaming) block.isFinal = true;
      break;
    }
  }
  return raw;
}
