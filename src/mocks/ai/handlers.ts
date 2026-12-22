import { http, HttpResponse } from 'msw/http';
import type { AiRun, ConversationDetail, StepUpdate, Turn } from '@/api/ai/contracts';
import { createClientId } from '@/utils';
import { accessSessionServer } from '../auth/mock-store';
import { requireSuperAdmin } from '../identity/users-roles-handlers';
import { fail, nowIso } from '../identity/state';
import { demoTurn } from './script';

const encoder = new TextEncoder();
function frame(event: string, payload: object) {
  return encoder.encode('event: ' + event + '\ndata: ' + JSON.stringify(payload) + '\n\n');
}

// AI modified: keep only the delivered prefix for a stop checkpoint, never the unapproved tool batch.
const streamingText = new Map<string, string>();
function stream(run: AiRun, turn: Turn, request: Request) {
  const { calls, text } = demoTurn(run, turn);
  const characters = Array.from(text);
  const chunkSize = Math.max(turn.language === 'en-US' ? 3 : 1, Math.ceil(characters.length / 50));
  let offset = 0;
  let cancelled = false;
  run.status = 'running';
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(frame('run', { runId: run.id, status: 'running' }));
    },
    async pull(controller) {
      await new Promise((resolve) => setTimeout(resolve, offset ? 42 : 150));
      if (cancelled) return;
      if (request.signal.aborted) return controller.close();
      if (offset < characters.length) {
        const part = characters.slice(offset, offset + chunkSize).join('');
        offset += chunkSize;
        streamingText.set(run.id, characters.slice(0, offset).join(''));
        controller.enqueue(frame('text-delta', { text: part }));
        if (offset < characters.length) return;
      }

      // Reopen the transaction only at the end so stop, reload and account changes can take effect.
      const saved = await accessSessionServer((state) => {
        const session = state.session;
        if (
          cancelled ||
          request.signal.aborted ||
          !session ||
          session.expiresAt <= Date.now() ||
          session.mustChangePassword ||
          !session.user.isSuperAdmin ||
          session.authContext !== request.headers.get('X-Auth-Context')
        )
          return false;
        const chat = state.aiConversations?.[session.user.id]?.find(
          (entry) => entry.id === run.conversationId,
        );
        const current = chat?.runs.find((entry) => entry.id === run.id);
        if (
          !chat ||
          !current ||
          current.status !== 'running' ||
          current.steps.length !== run.steps.length
        )
          return false;
        current.steps.push(...calls);
        current.tools = [...new Set(current.steps.map((step) => step.toolName))];
        current.status = calls.length ? 'waiting' : 'completed';
        chat.updatedAt = nowIso();
        streamingText.delete(run.id);
        if (text || calls.length)
          chat.messages.push({
            role: 'assistant',
            content: text,
            runId: current.id,
            toolCallIds: calls.map((step) => step.callId),
          });
        if (text) {
          current.summary = text;
          current.tags = current.steps.some((step) => step.risk === 'write')
            ? [turn.language === 'en-US' ? 'Account draft' : '账号草稿']
            : [turn.language === 'en-US' ? 'Lookup' : '查询'];
        }
        return true;
      });
      if (cancelled) return;
      if (!saved) {
        controller.enqueue(frame('error', { code: 'AI_CONFLICT' }));
      } else {
        for (const step of calls) {
          controller.enqueue(
            frame('tool-call', {
              callId: step.callId,
              name: step.toolName,
              arguments: step.arguments,
              approvalId: step.risk === 'write' ? createClientId() : undefined,
            }),
          );
        }
        controller.enqueue(frame('done', { finish: calls.length ? 'tool-calls' : 'stop' }));
      }
      controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  return new HttpResponse(body, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// AI modified: reuse the demo server's atomic per-account storage so tabs and reloads see each checkpoint.
export const aiHandlers = [
  http.all('/api/ai/*', async ({ request }) => {
    const { pathname, searchParams } = new URL(request.url);
    const [resource, id, action] = pathname.slice('/api/ai/'.length).split('/');
    const account = await requireSuperAdmin(request);
    if (account instanceof Response) return account;
    if (resource === 'status') return HttpResponse.json({ data: { enabled: true, model: 'mock' } });
    const method = request.method;
    const body: unknown = method === 'POST' || method === 'PATCH' ? await request.json() : null;
    const page = Number(searchParams.get('page')) || 1,
      size = Number(searchParams.get('pageSize')) || 20;
    function list<T>(rows: T[]) {
      return HttpResponse.json({
        data: { records: rows.slice((page - 1) * size, page * size), total: rows.length },
      });
    }
    return accessSessionServer((state) => {
      state.aiConversations ??= {};
      const chats = (state.aiConversations[account.id] ??= []);
      const missing = () => fail(404, 'AI_NOT_FOUND', '任务不存在');
      if (resource === 'runs') {
        const runs = chats
          .flatMap((chat) => chat.runs)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
        if (!id) {
          const q = searchParams.get('q') ?? '',
            tool = searchParams.get('toolName'),
            days = Number(searchParams.get('days'));
          return list(
            runs.filter(
              (run) =>
                (run.title + run.goal + run.summary).includes(q) &&
                (!tool || run.tools.includes(tool)) &&
                (!days || Date.parse(run.startedAt) > Date.now() - days * 86400000),
            ),
          );
        }
        const run = runs.find((entry) => entry.id === id);
        if (!run) return missing();
        if (method === 'GET') return HttpResponse.json({ data: run });
        const update = body as { kind: string; steps: StepUpdate[] };
        if (update.kind === 'cancel') {
          if (['running', 'interrupted', 'waiting'].includes(run.status)) {
            const content = streamingText.get(run.id);
            if (content)
              chats
                .find((chat) => chat.id === run.conversationId)
                ?.messages.push({ role: 'assistant', runId: run.id, content });
            streamingText.delete(run.id);
            run.status = 'cancelled';
          }
        } else
          for (const change of update.steps) {
            const step = run.steps.find((entry) => entry.callId === change.callId);
            if (!step || step.finishedAt) return fail(409, 'AI_CONFLICT', '任务状态已变化');
            step.status = change.status;
            if (change.status === 'approved')
              Object.assign(step, {
                approvedAt: nowIso(),
                operationId: change.operationId,
                approvalKey: change.approvalKey,
              });
            else {
              step.resultSummary = change.output;
              if (change.status !== 'failed' || !step.approvedAt) step.finishedAt = nowIso();
            }
          }
        return HttpResponse.json({ data: { id } });
      }
      if (!id && method === 'GET')
        return list(chats.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      if (!id && method === 'POST') {
        const chat: ConversationDetail = {
          id: createClientId(),
          title: (body as { title: string }).title,
          messages: [],
          runs: [],
          updatedAt: nowIso(),
        };
        chats.unshift(chat);
        return HttpResponse.json({ data: chat }, { status: 201 });
      }
      const chat = chats.find((entry) => entry.id === id);
      if (!chat) return missing();
      if (action === 'completions') {
        const turn = body as Turn;
        if (turn.input.kind === 'user') {
          const goal = turn.input.text;
          chat.messages.push({ role: 'user', content: goal, runId: turn.runId });
          chat.runs.push({
            id: turn.runId,
            conversationId: chat.id,
            goal,
            mode: turn.mode,
            title: goal.slice(0, 80),
            steps: [],
            tools: [],
            startedAt: nowIso(),
            summary: '',
            status: 'running',
            tags: [],
          });
        }
        const run = chat.runs.find((entry) => entry.id === turn.runId);
        if (!run) return missing();
        if (!['running', 'interrupted', 'waiting'].includes(run.status))
          return fail(409, 'AI_CONFLICT', '任务状态已变化');
        return stream(run, turn, request);
      }
      if (method === 'DELETE') {
        chats.splice(chats.indexOf(chat), 1);
        return HttpResponse.json({ data: { deleted: true } });
      }
      if (method === 'PATCH') chat.title = (body as { title: string }).title;
      return HttpResponse.json({ data: chat });
    });
  }),
];
