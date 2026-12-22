import { computed, onScopeDispose, ref, shallowRef, type Ref } from 'vue';
import { useRoute } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { useQueryRuntime } from '@/query/runtime';
import { t } from '@/locales';
import { createClientId } from '@/utils';
import { useAssistantTools } from './assistant-tools';
import {
  aiQueryKeys,
  createConversation,
  listConversations,
  getConversation,
  checkpoint,
  type AiRun,
  type ConversationDetail,
} from '@/api/ai';
import { ApiError } from '@/http';
import type { LiveTurnBlock } from './timeline';
import type { Decision, Proposal } from './tool-execution';
import { useAgentChat } from './use-agent-chat';

export type AiActivity = 'idle' | 'running' | 'approval';

export function useAiAssistant(isOpen: Ref<boolean>) {
  const runtime = useQueryRuntime(),
    { registry, openUserDraft } = useAssistantTools(),
    route = useRoute();
  const context = runtime.identity.value?.context ?? '';
  const account = runtime.identity.value?.accountId;
  const isCurrent = () => context === runtime.identity.value?.context;
  const conversation = ref<ConversationDetail>();
  const draft = ref(''),
    mode = ref<AiRun['mode']>('execute');
  const phase = ref<
    'idle' | 'loading' | 'streaming' | 'tools' | 'approval' | 'writing' | 'stopping'
  >('idle');
  const isBusy = computed(() => phase.value !== 'idle');
  const error = ref('');
  const recovery = ref<'retry' | 'reload' | 'revise' | 'blocked'>('retry');
  const frozenBlocksByRunId = shallowRef(new Map<string, LiveTurnBlock[]>());
  const {
    liveBlocks,
    snapshotFrozenBlocks,
    replies,
    runAssistant,
    reset,
    stop: stopChat,
  } = useAgentChat();
  const proposals = shallowRef<Proposal[]>([]);
  const conversationPage = ref(1);
  const conversations = useQuery({
    // AI modified: a hidden sheet can finish its task without refetching the conversation list.
    enabled: isOpen,
    queryKey: computed(() => [...aiQueryKeys.conversations(context), conversationPage.value]),
    queryFn: ({ signal }) => listConversations(conversationPage.value, signal),
    staleTime: 0,
  });
  const lastRun = computed(() => conversation.value?.runs.at(-1));
  const pending = computed(() =>
    lastRun.value && ['running', 'waiting', 'interrupted'].includes(lastRun.value.status)
      ? lastRun.value
      : undefined,
  );
  // AI modified: a restored run may still need consent before its live approval card is recreated.
  const activity = computed<AiActivity>(() => {
    if (phase.value === 'approval') return 'approval';
    if (isBusy.value) return 'running';
    return pending.value?.steps.some(
      (step) => step.risk === 'write' && step.status === 'pending' && !step.approvedAt,
    )
      ? 'approval'
      : 'idle';
  });
  let task: AbortController | undefined;
  let decide: ((decision: Decision) => void) | undefined;
  let retryLoad: (() => Promise<void>) | undefined;
  const remembered = 'gvueter-lite:ai:conversation:' + account;
  const availableTools = computed(() => registry.available('execute'));
  onScopeDispose(() => {
    task?.abort();
    void stopChat();
    decide = undefined;
  });
  // AI modified: keep partial text until the durable reply for this run has arrived.
  function retainVisibleReply(run: AiRun) {
    const blocks = snapshotFrozenBlocks();
    if (blocks.length)
      frozenBlocksByRunId.value = new Map(frozenBlocksByRunId.value).set(run.id, blocks);
  }
  function showConversation(detail: ConversationDetail) {
    const frozen = frozenBlocksByRunId.value;
    for (const id of frozen.keys()) {
      if (
        !detail.runs.some((run) => run.id === id) ||
        detail.messages.some(
          (message) =>
            message.runId === id && message.role === 'assistant' && !message.toolCallIds?.length,
        )
      )
        frozen.delete(id);
    }
    conversation.value = detail;
    reset();
  }
  function newConversation() {
    if (isBusy.value) return;
    recovery.value = 'retry';
    frozenBlocksByRunId.value.clear();
    conversation.value = undefined;
    draft.value = '';
    error.value = '';
    reset();
    retryLoad = undefined;
    sessionStorage.removeItem(remembered);
  }
  async function open(id: string) {
    if (isBusy.value) return;
    error.value = '';
    phase.value = 'loading';
    const abort = new AbortController();
    task = abort;
    try {
      const detail = await getConversation(id, abort.signal);
      abort.signal.throwIfAborted();
      if (conversation.value?.id !== id) draft.value = '';
      showConversation(detail);
      recovery.value = 'retry';
      mode.value = detail.runs.at(-1)?.mode ?? 'execute';
      sessionStorage.setItem(remembered, id);
      retryLoad = undefined;
    } catch {
      recovery.value = 'reload';
      error.value = t('shell.ai.loadError');
      retryLoad = () => open(id);
    } finally {
      phase.value = 'idle';
    }
  }
  const prior = sessionStorage.getItem(remembered);
  if (prior) void open(prior);
  function respond(decision: Decision) {
    if (!decide) return;
    const resolve = decide;
    decide = undefined;
    phase.value = decision.approved ? 'writing' : 'tools';
    resolve(decision);
  }
  async function stop() {
    const run = pending.value;
    if (!run || ['loading', 'writing', 'stopping'].includes(phase.value)) return;
    // AI modified: halt local work even if cancelling on the server fails or takes time.
    retainVisibleReply(run);
    const cancellation = new AbortController();
    task?.abort();
    task = cancellation;
    phase.value = 'stopping';
    error.value = '';
    retryLoad = undefined;
    try {
      await stopChat();
      reset();
      proposals.value = [];
      decide = undefined;
      await checkpoint(run.id, null, cancellation.signal);
      run.status = 'cancelled';
      void runtime.client.invalidateQueries({ queryKey: aiQueryKeys.history(context) });
      void runtime.client.invalidateQueries({ queryKey: aiQueryKeys.conversations(context) });
    } catch {
      recovery.value = 'reload';
      error.value = t('shell.ai.loadError');
      retryLoad = () => open(run.conversationId);
    } finally {
      if (task === cancellation) phase.value = 'idle';
    }
  }
  async function start(resume = false) {
    if (isBusy.value || !isCurrent()) return;
    const text = draft.value.trim();
    if (resume ? !pending.value : !text || pending.value) return;
    const abort = new AbortController();
    task = abort;
    const { signal } = abort;
    phase.value = 'loading';
    error.value = '';
    recovery.value = 'retry';
    reset();
    retryLoad = undefined;
    try {
      if (!conversation.value) {
        const created = await createConversation(text.slice(0, 80), signal);
        signal.throwIfAborted();
        conversation.value = { ...created, messages: [], runs: [] };
        sessionStorage.setItem(remembered, created.id);
      }
      if (!resume) {
        const id = createClientId();
        conversation.value.messages.push({ role: 'user', content: text, runId: id });
        conversation.value.runs.push({
          id,
          conversationId: conversation.value.id,
          goal: text,
          title: text,
          mode: mode.value,
          status: 'running',
          steps: [],
          startedAt: new Date().toISOString(),
          tags: [],
          summary: '',
          tools: [],
        });
        draft.value = '';
      }
      const run = lastRun.value!;
      // AI modified: resume only the unfinished answer. Earlier tool results stay in their original position.
      if (resume) {
        frozenBlocksByRunId.value.delete(run.id);
        if (run.status === 'interrupted')
          conversation.value.messages = conversation.value.messages.filter(
            (message) =>
              message.runId !== run.id ||
              message.role !== 'assistant' ||
              message.toolCallIds?.length,
          );
      }
      const finish = await runAssistant(
        {
          run,
          signal,
          tools: () => (isCurrent() ? registry.available(run.mode) : []),
          page: () => ({
            name: String(route.name ?? ''),
            title: document.title.slice(0, 256),
            path: route.matched.at(-1)?.path ?? '/',
          }),
          approve: (changes) =>
            new Promise<Decision>((resolve, reject) => {
              proposals.value = changes;
              phase.value = 'approval';
              decide = resolve;
              signal.addEventListener('abort', () => reject(new Error('CANCELLED')), {
                once: true,
              });
            }),
          phase: (state) => {
            phase.value = state;
            if (state !== 'writing') proposals.value = [];
          },
        },
        resume ? undefined : text,
      );
      run.status = finish === 'stop' ? 'completed' : 'limit';
      if (finish === 'limit') error.value = t('shell.ai.limit');
    } catch (cause) {
      if (!signal.aborted) {
        if (lastRun.value) retainVisibleReply(lastRun.value);
        const code =
          cause instanceof ApiError ? cause.code : cause instanceof Error ? cause.message : '';
        const denied =
          code === 'FORBIDDEN' ||
          code === 'UNAUTHORIZED' ||
          (cause instanceof ApiError && cause.status === 403);
        if (denied || code === 'AI_LIMIT') recovery.value = 'blocked';
        else if (
          [
            'APPROVAL_CHANGED',
            'TOOL_UNAVAILABLE',
            'DRAFT_UNAVAILABLE',
            'DUPLICATE_USERNAME',
            'RECORD_CHANGED',
          ].includes(code ?? '')
        )
          recovery.value = 'revise';
        error.value = t(
          denied
            ? 'shell.ai.permissionError'
            : code === 'AI_LIMIT'
              ? 'shell.ai.limit'
              : code === 'WRITE_FAILED'
                ? 'shell.ai.writeError'
                : code === 'AI_CONFLICT' || code === 'RECORD_CHANGED' || code === 'APPROVAL_CHANGED'
                  ? 'shell.ai.conflictError'
                  : code === 'DUPLICATE_USERNAME'
                    ? 'shell.ai.duplicateError'
                    : code === 'TOOL_UNAVAILABLE' || code === 'DRAFT_UNAVAILABLE'
                      ? 'shell.ai.unavailableError'
                      : code === 'AI_PROVIDER_ERROR'
                        ? 'shell.ai.providerError'
                        : cause instanceof TypeError || code === 'STREAM_INTERRUPTED'
                          ? 'shell.ai.networkError'
                          : 'shell.ai.runError',
        );
      }
    } finally {
      proposals.value = [];
      decide = undefined;
      // AI modified: after interrupted streams read durable step receipts before enabling retry.
      if (isCurrent() && !signal.aborted && conversation.value) {
        phase.value = 'loading';
        const id = conversation.value.id;
        try {
          const detail = await getConversation(id, signal);
          if (!detail.runs.some((run) => run.id === lastRun.value?.id) && !resume)
            draft.value = text;
          showConversation(detail);
        } catch {
          recovery.value = 'reload';
          error.value = t('shell.ai.loadError');
          retryLoad = () => open(id);
        }
        void runtime.client.invalidateQueries({ queryKey: aiQueryKeys.conversations(context) });
        void runtime.client.invalidateQueries({ queryKey: aiQueryKeys.history(context) });
      }
      if (task === abort) phase.value = 'idle';
    }
  }
  // AI modified: regenerating is a new read-only turn. A previous approval never authorizes another action.
  function canRegenerate(run: AiRun) {
    return (
      run.id === lastRun.value?.id &&
      !isBusy.value &&
      !pending.value &&
      !draft.value.trim() &&
      !run.steps.some((step) => step.risk === 'write')
    );
  }
  async function regenerate(run: AiRun) {
    if (!canRegenerate(run)) return;
    // AI modified: a failed regeneration must stay read-only even on manual retry.
    mode.value = 'read';
    draft.value = run.goal;
    await start();
  }
  async function editAndResend(run: AiRun) {
    if (isBusy.value) return;
    if (pending.value) {
      if (recovery.value !== 'revise') return;
      await stop();
      if (error.value) return;
    }
    error.value = '';
    draft.value = run.goal;
  }
  async function retry() {
    if (isBusy.value) return;
    if (retryLoad) await retryLoad();
    else await start(!!pending.value);
  }
  return {
    availableTools,
    openUserDraft,
    activity,
    phase,
    conversation,
    conversations,
    conversationPage,
    draft,
    mode,
    pending,
    lastRun,
    replies,
    liveBlocks,
    frozenBlocksByRunId,
    canRegenerate,
    regenerate,
    editAndResend,
    recovery,
    error,
    isBusy,
    proposals,
    respond,
    open,
    newConversation,
    start,
    stop,
    retry,
  };
}
