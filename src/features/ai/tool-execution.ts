import { ApiError } from '@/http';
import { checkpoint, type AiRun, type AiStep, type StepUpdate } from '@/api/ai';
import type { AssistantTool } from '@/composables/agent-tools/registry';
import { approvalKey, operationIdFor } from '@/composables/agent-tools/approval';

export interface Proposal {
  toolName: string;
  preview: string;
}
export type Decision = { approved: true } | { approved: false; reason: string };
export interface ToolSession {
  run: AiRun;
  signal: AbortSignal;
  tools: () => AssistantTool[];
  approve: (changes: Proposal[]) => Promise<Decision>;
  phase: (state: 'streaming' | 'tools' | 'writing') => void;
}

// AI modified: remove credentials and contact fields before returning any tool output to the model.
export function safeOutput(output: unknown): Record<string, unknown> {
  const json = JSON.stringify(output ?? null, (key, field: unknown) => {
    if (
      /email|phone|mobile|avatar|password|token|secret|cookie|ipAddress|userAgent|authContext|operationId|approvalKey|^detail$/i.test(
        key,
      )
    )
      return undefined;
    if (field && typeof field === 'object' && 'username' in field && 'displayName' in field) {
      const allowed = ['id', 'username', 'displayName', 'enabled', 'roleId', 'roleName'];
      return Object.fromEntries(Object.entries(field).filter(([name]) => allowed.includes(name)));
    }
    return field;
  });
  if (new TextEncoder().encode(json).length > 32000)
    return { error: 'OUTPUT_TOO_LARGE', hint: 'Narrow the search or reduce pageSize.' };
  return { payload: JSON.parse(json) as unknown };
}

export async function executeBatch(session: ToolSession, steps: AiStep[]) {
  const { run, signal } = session;
  session.phase('tools');
  function toolFor(step: AiStep) {
    const tool = session
      .tools()
      .find((tool) => tool.name === step.toolName && tool.risk === step.risk);
    if (!tool || (run.mode === 'read' && tool.risk === 'write'))
      throw new Error('TOOL_UNAVAILABLE');
    return tool;
  }
  async function save(step: AiStep, update: StepUpdate) {
    signal.throwIfAborted();
    await checkpoint(run.id, [update], signal);
    Object.assign(step, {
      status: update.status,
      resultSummary: update.output,
      finishedAt: new Date().toISOString(),
    });
  }
  const reads = steps.filter((step) => step.risk !== 'write');
  for (let offset = 0; offset < reads.length; offset += 4) {
    await Promise.all(
      reads.slice(offset, offset + 4).map(async (step) => {
        let update: StepUpdate;
        try {
          const output = await toolFor(step).execute(step.arguments, { signal, runId: run.id });
          update = { callId: step.callId, status: 'succeeded', output: safeOutput(output) };
        } catch {
          update = { callId: step.callId, status: 'failed', output: { error: 'TOOL_FAILED' } };
        }
        await save(step, update);
      }),
    );
  }
  // AI modified: wait for consent on the exact, validated inputs and persist it before any business request.
  const writes = steps.filter((step) => step.risk === 'write');
  if (!writes.length) return;
  const pending: StepUpdate[] = [],
    proposals: Proposal[] = [];
  for (const step of writes) {
    const tool = toolFor(step);
    const key = await approvalKey(step.toolName, step.arguments);
    const operationId = await operationIdFor(run.id, step.callId);
    if (step.approvedAt) {
      if (step.approvalKey !== key || step.operationId !== operationId)
        throw new Error('APPROVAL_CHANGED');
      continue;
    }
    if (!tool.preview) throw new Error('NO_PREVIEW');
    proposals.push({
      toolName: step.toolName,
      preview: await tool.preview(step.arguments, signal),
    });
    pending.push({ callId: step.callId, status: 'approved', approvalKey: key, operationId });
  }
  signal.throwIfAborted();
  if (pending.length) {
    const decision = await session.approve(proposals);
    signal.throwIfAborted();
    if (!decision.approved) {
      for (const step of writes)
        await save(step, {
          callId: step.callId,
          status: 'rejected',
          output: { rejected: true, reason: decision.reason },
        });
      return;
    }
    session.phase('writing');
    await checkpoint(run.id, pending, signal);
    for (const approval of pending)
      Object.assign(
        writes.find((step) => step.callId === approval.callId)!,
        approval,
        { approvedAt: new Date().toISOString() },
      );
  }
  session.phase('writing');
  for (const step of writes) {
    signal.throwIfAborted();
    if (
      !step.operationId ||
      step.approvalKey !== (await approvalKey(step.toolName, step.arguments))
    )
      throw new Error('APPROVAL_CHANGED');
    let output: unknown;
    try {
      output = await toolFor(step).execute(step.arguments, {
        signal,
        runId: run.id,
        operationId: step.operationId,
      });
    } catch (cause) {
      // AI modified: expose only known recovery reasons, never raw business errors or model output.
      const failure =
        cause instanceof ApiError && cause.status === 403
          ? 'FORBIDDEN'
          : cause instanceof ApiError && cause.status === 409
            ? 'RECORD_CHANGED'
            : cause instanceof Error &&
                ['DRAFT_UNAVAILABLE', 'DUPLICATE_USERNAME', 'TOOL_UNAVAILABLE'].includes(
                  cause.message,
                )
              ? cause.message
              : 'WRITE_FAILED';
      signal.throwIfAborted();
      await checkpoint(
        run.id,
        [{ callId: step.callId, status: 'failed', output: { error: failure } }],
        signal,
      );
      step.status = 'failed';
      throw new Error(failure);
    }
    await save(step, { callId: step.callId, status: 'succeeded', output: safeOutput(output) });
  }
}
