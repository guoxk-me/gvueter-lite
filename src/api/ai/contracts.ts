import { z } from 'zod';
const mode = z.enum(['read', 'execute']);
const dictionary = z.record(z.string(), z.unknown());
export const aiStatus = z.object({ enabled: z.boolean(), model: z.string() });
export const conversation = z.object({ id: z.string(), title: z.string(), updatedAt: z.string() });
export const callSchema = z.object({
  name: z.string(),
  callId: z.string().min(1),
  arguments: dictionary,
  approvalId: z.string().min(1).optional(),
});
export const stepSchema = z.object({
  callId: z.string(),
  toolName: z.string(),
  arguments: dictionary,
  risk: z.enum(['read', 'ui', 'write']),
  status: z.enum(['pending', 'approved', 'succeeded', 'failed', 'rejected']),
  operationId: z.string().nullish(),
  approvalKey: z.string().nullish(),
  approvedAt: z.string().nullish(),
  resultSummary: dictionary.nullish(),
  finishedAt: z.string().nullish(),
});
export const runSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  mode,
  goal: z.string(),
  title: z.string(),
  status: z.string(),
  summary: z.string(),
  tags: z.array(z.string()),
  startedAt: z.string(),
  steps: z.array(stepSchema).default([]),
  tools: z.array(z.string()).default([]),
});
export const detailSchema = conversation.extend({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string(),
      runId: z.string(),
      toolCallIds: z.array(z.string()).optional(),
    }),
  ),
  runs: z.array(runSchema),
});
export const streamEvent = z.discriminatedUnion('event', [
  z.object({
    event: z.literal('run'),
    payload: z.object({ runId: z.string(), status: z.string() }),
  }),
  z.object({ event: z.literal('tool-call'), payload: callSchema }),
  z.object({ event: z.literal('text-delta'), payload: z.object({ text: z.string() }) }),
  z.object({
    event: z.literal('usage'),
    payload: z.object({ promptTokens: z.number(), completionTokens: z.number() }),
  }),
  z.object({
    event: z.literal('done'),
    payload: z.object({ finish: z.enum(['stop', 'tool-calls', 'limit']) }),
  }),
  z.object({ event: z.literal('error'), payload: z.object({ code: z.string() }) }),
]);
export type AiEvent = z.output<typeof streamEvent>;
export type AiStep = z.output<typeof stepSchema>;
export type AiRun = z.output<typeof runSchema>;
export type Conversation = z.output<typeof conversation>;
export type ConversationDetail = z.output<typeof detailSchema>;
export interface StepUpdate {
  callId: string;
  status: Exclude<AiStep['status'], 'pending'>;
  operationId?: string;
  approvalKey?: string;
  output?: Record<string, unknown>;
}
export interface Turn {
  runId: string;
  mode: AiRun['mode'];
  language: string;
  page: { name: string; title: string; path: string };
  tools: {
    name: string;
    risk: AiStep['risk'];
    description: string;
    parameters: Record<string, unknown>;
  }[];
  input:
    | { kind: 'user'; text: string }
    | { kind: 'resume' }
    | { kind: 'tool-results'; results: StepUpdate[] };
}
export interface HistoryFilters {
  q?: string;
  days?: number;
  toolName?: string;
  page?: number;
  pageSize?: number;
}
