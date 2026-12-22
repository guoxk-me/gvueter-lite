<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import {
  ArrowDown,
  ArrowUpLeft,
  Check,
  Copy,
  History,
  LoaderCircle,
  MessageSquareReply,
  PenLine,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
} from '@lucide/vue';
import { useAppI18n } from '@/locales';
import { Badge } from '@/components/ui/badge';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import type { AiRun } from '@/api/ai';
import { useAiAssistant } from './use-ai-assistant';
import { buildRunTimeline, type RunTimelineBlock } from './timeline';
import AiPanelFrame from './AiPanelFrame.vue';
import AiPanelHeader from './AiPanelHeader.vue';
import AiHistoryPanel from './AiHistoryPanel.vue';
import AiComposer from './AiComposer.vue';
import AiIconButton from './AiIconButton.vue';
import AiMarkdown from './AiMarkdown.vue';
import AiApprovalCard from './AiApprovalCard.vue';

import AiStepList from './AiStepList.vue';
import AiRecoveryCard from './AiRecoveryCard.vue';
import { runStatusBadgeClass } from './tool-labels';
const props = defineProps<{ docked: boolean; canExpand: boolean; model: string }>();
const emit = defineEmits<{ close: [] }>();
const isOpen = defineModel<boolean>('open', { required: true });
const expanded = defineModel<boolean>('expanded', { required: true });
const { t } = useAppI18n();
const assistant = useAiAssistant(isOpen);
const {
  activity,
  phase,
  conversation,
  liveBlocks,
  frozenBlocksByRunId,
  draft,
  pending,
  lastRun,
  replies,
  error,
  isBusy,
  proposals,
  respond,
  open,
  newConversation,
  regenerate,
  canRegenerate,
  editAndResend,
  openUserDraft,
  availableTools,
} = assistant;
const visibleRuns = computed(() => conversation.value?.runs ?? []);
const isSaving = ref(false);
const historyOpen = ref(false);
// AI modified: keep feedback when a breakpoint remounts the review, never carry it to another proposal.
const isRevising = ref(false);
const feedback = ref('');
watch(proposals, () => {
  isRevising.value = false;
  feedback.value = '';
});
const history = useTemplateRef('history');
const composer = useTemplateRef('composer');
const feed = useTemplateRef('feed');
// AI modified: only an approved draft may be handed to the ordinary user editor.
const prepared = computed(() =>
  lastRun.value?.steps
    .slice()
    .reverse()
    .find((step) => step.toolName === 'gvueter_prepare_user' && step.status === 'succeeded'),
);
const isOpeningDraft = ref(false);
async function reviewDraft() {
  if (!prepared.value || isOpeningDraft.value || isBusy.value) return;
  isOpeningDraft.value = true;
  try {
    await openUserDraft(prepared.value.arguments);
    isOpen.value = false;
  } catch {
    error.value = t('shell.ai.draftError');
  } finally {
    isOpeningDraft.value = false;
  }
}
const canClose = computed(
  () => phase.value !== 'writing' && !isSaving.value && !isOpeningDraft.value,
);
const prompts = [
  { key: 'exampleRead', icon: Search, tool: 'gvueter_filter_users' },
  { key: 'exampleWrite', icon: UserPlus, tool: 'gvueter_prepare_user' },
  { key: 'exampleHistory', icon: History, tool: 'ai_search_history' },
] as const;
const quickPrompts = computed(() =>
  prompts.filter((prompt) => availableTools.value.some((tool) => tool.name === prompt.tool)),
);

defineExpose({ activity, canClose });
function focus() {
  void nextTick(() => {
    if (!isOpen.value) return;
    const panel = document.querySelector<HTMLElement>('[data-ai-panel]');
    if (historyOpen.value)
      panel
        ?.querySelector<HTMLInputElement>('input:not([type=file])')
        ?.focus({ preventScroll: true });
    else if (!isBusy.value && !pending.value) composer.value?.focus();
    else feed.value?.focus({ preventScroll: true });
  });
}
function dismiss() {
  if (!canClose.value) return;
  isOpen.value = false;
}
useEventListener(document, 'keydown', (event) => {
  if (
    !isOpen.value ||
    !props.docked ||
    event.key !== 'Escape' ||
    event.isComposing ||
    event.defaultPrevented
  )
    return;
  if (
    event.target !== document.body &&
    !(event.target instanceof Element && event.target.closest('[data-ai-panel]'))
  )
    return;
  if (
    document.querySelector(
      '[data-state="open"]:is([role="dialog"],[role="menu"],[role="listbox"],[role="alertdialog"])',
    )
  )
    return;
  event.preventDefault();
  if (historyOpen.value) history.value?.back();
  else dismiss();
});
watch([isOpen, () => props.docked, historyOpen], focus, { immediate: true, flush: 'post' });
// AI modified: return focus after loading without stealing it from a side-by-side editor.
watch(isBusy, (busy) => {
  if (
    !busy &&
    !historyOpen.value &&
    (document.activeElement === feed.value || document.activeElement === document.body)
  )
    focus();
});

async function selectConversation(id: string) {
  historyOpen.value = false;
  if (conversation.value?.id !== id) await open(id);
  focus();
}
function create(run?: AiRun) {
  newConversation();
  historyOpen.value = false;
  if (run) draft.value = t('shell.ai.reference', { id: run.id, goal: run.goal });
  focus();
}
async function handleEditResend(run: AiRun) {
  await editAndResend(run);
  focus();
}
const copied = ref('');
const copyFailed = ref('');
async function copyText(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copyFailed.value = '';
    copied.value = key;
    setTimeout(() => {
      if (copied.value === key) copied.value = '';
    }, 1800);
  } catch {
    copyFailed.value = key;
  }
}
const isFollowing = ref(true);
const isTyping = computed(() => replies.value.at(-1)?.streaming === true);
const isThinking = computed(() => phase.value === 'streaming' && !isTyping.value);
function timelineFor(run: AiRun): RunTimelineBlock[] {
  const isCurrentRun = run.id === lastRun.value?.id;
  return buildRunTimeline(
    run,
    conversation.value?.messages ?? [],
    isCurrentRun ? liveBlocks.value : undefined,
    frozenBlocksByRunId.value.get(run.id),
  );
}

// AI modified: release auto-scroll immediately on upward wheel/touch so streaming never fights the reader.
let lastScrollTop = 0;
let lastTouchY: number | undefined;
function onWheel(event: WheelEvent) {
  if (event.deltaY < 0) isFollowing.value = false;
}
function onTouchStart(event: TouchEvent) {
  lastTouchY = event.touches[0]?.clientY;
}
function onTouchMove(event: TouchEvent) {
  const currentY = event.touches[0]?.clientY;
  if (lastTouchY !== undefined && currentY !== undefined && currentY > lastTouchY + 6) {
    isFollowing.value = false;
  }
  lastTouchY = currentY;
}
function trackScroll() {
  const panel = feed.value;
  if (!panel) return;
  const distance = panel.scrollHeight - panel.scrollTop - panel.clientHeight;
  if (distance < 24) isFollowing.value = true;
  else if (panel.scrollTop < lastScrollTop - 2) isFollowing.value = false;
  lastScrollTop = panel.scrollTop;
}
function followLatest() {
  isFollowing.value = true;
  const panel = feed.value;
  if (!panel) return;
  panel.scrollTop = panel.scrollHeight;
  lastScrollTop = panel.scrollTop;
}
// AI modified: the scroll container is recreated when reopening a conversation.
watch(feed, (panel) => {
  if (panel) void nextTick(followLatest);
});
watch(
  [
    () => lastRun.value?.id,
    historyOpen,
    phase,
    replies,
    proposals,
    () => lastRun.value?.steps.length,
  ],
  ([id, section], [previousId, previousSection]) => {
    if (!isOpen.value) return;
    if (id === previousId && section === previousSection) {
      trackScroll();
      if (!isFollowing.value) return;
    }
    void nextTick(followLatest);
  },
);
</script>
<template>
  <TooltipProvider :delay-duration="350"
    ><AiPanelFrame
      :open="isOpen"
      :docked="docked"
      :can-close="canClose"
      :history="historyOpen"
      @focus="focus"
      @dismiss="dismiss"
      @closed="emit('close')"
      @back="history?.back()"
    >
      <div
        class="relative flex min-h-0 flex-1 flex-col overflow-clip pb-[env(safe-area-inset-bottom)]"
      >
        <div class="flex min-h-0 flex-1 flex-col" :inert="historyOpen">
          <AiPanelHeader
            :assistant="assistant"
            :model="model"
            :can-expand="canExpand"
            :can-close="canClose"
            v-model:expanded="expanded"
            @history="historyOpen = true"
            @create="create()"
            @close="dismiss"
          />
          <div
            ref="feed"
            tabindex="-1"
            role="region"
            :aria-label="t('shell.ai.chat')"
            @wheel.passive="onWheel"
            @touchstart.passive="onTouchStart"
            @touchmove.passive="onTouchMove"
            @scroll.passive="trackScroll"
            class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 text-[13.5px] leading-[1.65] [overflow-wrap:anywhere] outline-none [scrollbar-width:thin]"
          >
            <div
              v-if="!visibleRuns.length && !isBusy && !error"
              class="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-3 px-1 py-6"
            >
              <Sparkles class="size-6 text-primary" />
              <h3 class="text-lg font-semibold tracking-tight">{{ t('shell.ai.empty') }}</h3>
              <div class="space-y-1">
                <Button
                  v-for="prompt in quickPrompts"
                  :key="prompt.key"
                  variant="ghost"
                  class="group h-auto w-full justify-start gap-2.5 px-1 py-2 text-left text-[13px] font-normal whitespace-normal text-muted-foreground"
                  @click="
                    draft = t('shell.ai.' + prompt.key);
                    focus();
                  "
                >
                  <component :is="prompt.icon" class="size-4 shrink-0" /><span class="flex-1">{{
                    t('shell.ai.' + prompt.key)
                  }}</span>
                  <ArrowUpLeft class="size-3.5 opacity-0 group-hover:opacity-100" />
                </Button>
              </div>
              <p class="border-t pt-3 text-[11px] leading-5 text-muted-foreground">
                {{ t('shell.ai.privacy') }}
              </p>
            </div>
            <article v-for="run in visibleRuns" :key="run.id" class="space-y-2.5">
              <div class="group/user flex flex-col items-end gap-1">
                <div
                  class="ml-auto w-fit max-w-[90%] space-y-1.5 rounded-2xl rounded-tr-md border border-border/40 bg-secondary/90 px-3.5 py-2.5"
                >
                  <p class="whitespace-pre-wrap">{{ run.goal }}</p>
                </div>
                <div
                  v-if="!isBusy"
                  class="flex items-center gap-0.5 transition-opacity group-focus-within/user:opacity-100 group-hover/user:opacity-100 [@media(hover:hover)]:opacity-0"
                >
                  <AiIconButton
                    :label="t('shell.ai.copyPrompt')"
                    class="size-6"
                    @click="copyText('prompt:' + run.id, run.goal)"
                  >
                    <Check
                      v-if="copied === 'prompt:' + run.id"
                      class="size-3 text-emerald-600"
                    /><Copy v-else class="size-3" />
                  </AiIconButton>
                  <AiIconButton
                    v-if="!pending && !draft.trim()"
                    :label="t('shell.ai.editResend')"
                    class="size-6"
                    @click="handleEditResend(run)"
                  >
                    <PenLine class="size-3" />
                  </AiIconButton>
                  <span
                    v-if="copyFailed === 'prompt:' + run.id"
                    class="text-xs text-destructive"
                    role="alert"
                    >{{ t('shell.ai.copyError') }}</span
                  >
                </div>
              </div>

              <template v-for="block in timelineFor(run)" :key="block.key">
                <AiStepList
                  v-if="block.kind === 'steps'"
                  :steps="block.steps"
                  :run-status="run.status"
                  :active="isBusy && run.id === lastRun?.id"
                  :waiting-approval="phase === 'approval' && run.id === lastRun?.id"
                />

                <div
                  v-else-if="block.kind === 'revision'"
                  class="flex items-start gap-1.5 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
                >
                  <MessageSquareReply class="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span>{{ t('shell.ai.revisionSubmitted', { reason: block.reason }) }}</span>
                </div>

                <div v-else class="group/reply min-w-0">
                  <AiMarkdown
                    :text="block.text"
                    :streaming="phase === 'streaming' && block.streaming"
                  />
                  <div
                    v-if="!block.streaming"
                    class="mt-1 flex items-center gap-0.5 text-xs transition-opacity"
                    :class="
                      block.isFinal
                        ? 'opacity-80 hover:opacity-100'
                        : 'group-focus-within/reply:opacity-100 group-hover/reply:opacity-100 [@media(hover:hover)]:opacity-0'
                    "
                  >
                    <AiIconButton
                      :label="t('shell.ai.copyReply')"
                      class="size-7"
                      @click="copyText(block.key, block.text)"
                    >
                      <Check v-if="copied === block.key" class="text-emerald-600" /><Copy
                        v-else
                        class="size-3.5"
                      />
                    </AiIconButton>
                    <AiIconButton
                      v-if="
                        block.isFinal &&
                        run.id === lastRun?.id &&
                        !isBusy &&
                        !pending &&
                        run.status === 'completed' &&
                        canRegenerate(run)
                      "
                      :label="t('shell.ai.regenerate')"
                      class="size-7"
                      @click="regenerate(run)"
                    >
                      <RefreshCw class="size-3.5" />
                    </AiIconButton>
                    <span
                      v-if="copyFailed === block.key"
                      role="alert"
                      class="text-xs text-destructive"
                      >{{ t('shell.ai.copyError') }}</span
                    >
                  </div>
                </div>
              </template>

              <div
                v-if="run.status === 'cancelled' || run.status === 'limit'"
                class="flex flex-wrap items-center gap-2 pt-0.5"
              >
                <Badge variant="outline" :class="runStatusBadgeClass(run.status)">
                  {{ t('shell.ai.' + run.status) }}
                </Badge>

                <template v-if="canRegenerate(run)">
                  <Button
                    size="sm"
                    variant="ghost"
                    class="h-6 gap-1 px-2 text-xs text-muted-foreground"
                    @click="regenerate(run)"
                  >
                    <RefreshCw class="size-3" />{{ t('shell.ai.regenerate') }}
                  </Button>
                </template>
              </div>
            </article>

            <div
              v-if="isThinking"
              role="status"
              class="ai-thinking flex items-center gap-2 text-xs font-medium"
            >
              <LoaderCircle
                class="size-3.5 shrink-0 animate-spin text-primary"
                aria-hidden="true"
              />

              <span>{{ t('shell.ai.streaming') }}</span>
            </div>
            <AiApprovalCard
              v-if="proposals.length"
              v-model:editing="isRevising"
              v-model:reason="feedback"
              :changes="proposals"
              :busy="phase !== 'approval'"
              @decide="respond"
            />
            <p
              v-else-if="
                isBusy && phase !== 'streaming' && !(phase === 'loading' && replies.length)
              "
              role="status"
              class="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <LoaderCircle class="size-3.5 animate-spin" aria-hidden="true" />{{
                t('shell.ai.' + phase)
              }}
            </p>
            <Button
              v-if="prepared && !isBusy && !pending && lastRun?.status === 'completed'"
              class="ml-8"
              size="sm"
              :disabled="isOpeningDraft"
              @click="reviewDraft"
            >
              <LoaderCircle v-if="isOpeningDraft" class="animate-spin" aria-hidden="true" />
              <UserPlus v-else aria-hidden="true" />{{ t('shell.ai.openDraft') }}
            </Button>
            <AiRecoveryCard
              v-if="!isBusy && (pending || error)"
              :assistant="assistant"
              @revise="lastRun && handleEditResend(lastRun)"
            />
          </div>

          <div class="relative">
            <Button
              v-if="!isFollowing"
              :aria-label="t('shell.ai.latest')"
              class="absolute bottom-2 left-1/2 z-10 h-8 -translate-x-1/2 gap-1.5 rounded-full bg-card/95 px-3 text-xs shadow-sm backdrop-blur-xs"
              size="sm"
              variant="outline"
              @click="followLatest"
            >
              <span
                v-if="isBusy"
                class="size-1.5 rounded-full bg-primary motion-safe:animate-pulse"
                aria-hidden="true"
              />
              <ArrowDown class="size-3.5" />{{
                t(isBusy ? 'shell.ai.newReply' : 'shell.ai.latest')
              }}
            </Button>
          </div>
          <AiComposer ref="composer" :assistant="assistant" />
        </div>
        <Transition name="ai-history" @before-leave="($event as HTMLElement).inert = true">
          <AiHistoryPanel
            v-if="historyOpen"
            ref="history"
            v-model:saving="isSaving"
            :assistant="assistant"
            @back="historyOpen = false"
            @open="selectConversation"
            @repeat="create"
          />
        </Transition>
      </div> </AiPanelFrame
  ></TooltipProvider>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .ai-history-enter-active,
  .ai-history-leave-active {
    transition:
      transform 160ms ease,
      opacity 160ms ease;
  }
  .ai-history-enter-from,
  .ai-history-leave-to {
    transform: translateX(30%);
    opacity: 0;
  }
}

.ai-thinking span:first-of-type {
  color: var(--muted-foreground);
}
@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  .ai-thinking span:first-of-type {
    background: linear-gradient(
        100deg,
        var(--muted-foreground) 35%,
        var(--primary) 50%,
        var(--muted-foreground) 65%
      )
      100% center / 280% 100%;
    background-clip: text;
    color: transparent;
    animation: ai-thinking 1.8s ease-in-out infinite;
  }
}
@keyframes ai-thinking {
  to {
    background-position: 0% center;
  }
}
</style>
