import { z } from 'zod';
import { apiClient, streamPost } from '../client';
import {
  conversation,
  detailSchema,
  runSchema,
  aiStatus,
  streamEvent,
  type Turn,
  type AiEvent,
  type StepUpdate,
  type HistoryFilters,
} from './contracts';
export * from './contracts';
const page = <S extends z.ZodType>(schema: S) =>
  z.object({ records: z.array(schema), total: z.number() });
export const aiQueryKeys = {
  status: (context: string) => [context, 'ai', 'status'] as const,
  conversations: (context: string) => [context, 'ai', 'conversations'] as const,
  history: (context: string) => [context, 'ai', 'runs'] as const,
};
export function getAiStatus(signal?: AbortSignal) {
  return apiClient.get('/ai/status', { schema: aiStatus, signal });
}
export function listConversations(current = 1, signal?: AbortSignal) {
  return apiClient.get('/ai/conversations', {
    params: { page: current, pageSize: 20 },
    schema: page(conversation),
    signal,
  });
}
export function createConversation(title: string, signal?: AbortSignal) {
  return apiClient.post('/ai/conversations', { title }, { schema: conversation, signal });
}
export function getConversation(id: string, signal?: AbortSignal) {
  return apiClient.get(`/ai/conversations/${encodeURIComponent(id)}`, {
    schema: detailSchema,
    signal,
  });
}
export function renameConversation(id: string, title: string) {
  return apiClient.patch(
    `/ai/conversations/${encodeURIComponent(id)}`,
    { title },
    { schema: conversation.pick({ id: true, title: true }) },
  );
}
export function deleteConversation(id: string) {
  return apiClient.delete(`/ai/conversations/${encodeURIComponent(id)}`, {
    schema: z.object({ deleted: z.boolean() }),
  });
}
export function searchRuns(filters: HistoryFilters, signal?: AbortSignal) {
  return apiClient.get('/ai/runs', { params: { ...filters }, schema: page(runSchema), signal });
}
export function getRun(id: string, signal?: AbortSignal) {
  return apiClient.get(`/ai/runs/${encodeURIComponent(id)}`, { schema: runSchema, signal });
}
export function checkpoint(id: string, steps: StepUpdate[] | null, signal?: AbortSignal) {
  return apiClient.patch(
    `/ai/runs/${encodeURIComponent(id)}`,
    steps ? { kind: 'steps', steps } : { kind: 'cancel' },
    { schema: z.object({ id: z.string() }), signal },
  );
}
export function completeTurn(
  id: string,
  turn: Turn,
  signal: AbortSignal,
  receive: (event: AiEvent) => void,
) {
  return streamPost(
    `/ai/conversations/${encodeURIComponent(id)}/completions`,
    turn,
    signal,
    (event, payload) => receive(streamEvent.parse({ event, payload })),
  );
}
