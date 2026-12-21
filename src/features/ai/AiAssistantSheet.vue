<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  UserPlus,
  Eye,
  History,
  LoaderCircle,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  SendHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from '@lucide/vue';
import { useAppI18n } from '@/locales';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { deleteConversation, renameConversation, type AiRun } from '@/api/ai';
import { useAiAssistant } from './use-ai-assistant';
import AiMarkdown from './AiMarkdown.vue';
import AiApprovalCard from './AiApprovalCard.vue';
import AiRunHistory from './AiRunHistory.vue';
import AiStepList from './AiStepList.vue';
import { runStatusBadgeClass } from './tool-labels';

defineProps<{ model: string }>();
const emit = defineEmits<{ close: [] }>();
// AI modified: the shell owns visibility so a dismissed sheet keeps its task and unsent draft.
const isOpen = defineModel<boolean>('open', { required: true });
const { t } = useAppI18n();
const {
  activity,
  phase,
  availableTools,
  openUserDraft,
  conversation,
  conversations,
  conversationPage,
  draft,
  mode,
  pending,
  lastRun,
  replies,
  error,
  isBusy,
  proposals,
  respond,
  open,
  newConversation,
  start,
  stop,
  retry,
} = useAiAssistant(isOpen);
defineExpose({ activity });
const { data: threads, isError: hasListError, isFetching: isListing, refetch } = conversations;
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
const tab = ref('chat');
const operation = ref<'rename' | 'delete'>();
const title = ref(''),
  isSaving = ref(false),
  saveFailed = ref(false);
const feed = useTemplateRef('feed');
const canClose = computed(
  () => phase.value !== 'writing' && !isSaving.value && !isOpeningDraft.value,
);
const conversationOptions = computed(() => {
  const options = threads.value?.records ?? [];
  const current = conversation.value;
  return current && !options.some((entry) => entry.id === current.id)
    ? [current, ...options]
    : options;
});
const prompts = [
  { key: 'exampleRead', icon: Search, tool: 'gvueter_filter_users' },
  { key: 'exampleWrite', icon: UserPlus, tool: 'gvueter_prepare_user' },
  { key: 'exampleHistory', icon: History, tool: 'ai_search_history' },
] as const;
const quickPrompts = computed(() =>
  prompts.filter((prompt) => availableTools.value.some((tool) => tool.name === prompt.tool)),
);

function selectConversation(id: unknown) {
  if (typeof id !== 'string' || isBusy.value) return;
  operation.value = undefined;
  tab.value = 'chat';
  void open(id);
}
function repeat(run: AiRun) {
  newConversation();
  tab.value = 'chat';
  draft.value = t('shell.ai.reference', { id: run.id, goal: run.goal });
}
async function save() {
  const active = conversation.value;
  if (!active || isSaving.value) return;
  isSaving.value = true;
  saveFailed.value = false;
  try {
    if (operation.value === 'rename') {
      const updated = await renameConversation(active.id, title.value.trim());
      active.title = updated.title;
    } else {
      await deleteConversation(active.id);
      newConversation();
    }
    operation.value = undefined;
    await refetch();
  } catch {
    saveFailed.value = true;
  } finally {
    isSaving.value = false;
  }
}
function keydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void start();
  }
}
const isFollowing = ref(true);
const isTyping = computed(() => replies.value.at(-1)?.streaming === true);
const isThinking = computed(() => phase.value === 'streaming' && !isTyping.value);
// Keep the previous conversation indexed while the current response grows.
const savedReplies = computed(() => {
  const byRun = new Map<string, { text: string; streaming: boolean }[]>();
  for (const message of conversation.value?.messages ?? []) {
    if (message.role !== 'assistant' || !message.content) continue;
    const group = byRun.get(message.runId) ?? [];
    group.push({ text: message.content, streaming: false });
    byRun.set(message.runId, group);
  }
  return byRun;
});
function repliesFor(runId: string) {
  const saved = savedReplies.value.get(runId) ?? [];
  return runId === lastRun.value?.id && replies.value.length ? [...saved, ...replies.value] : saved;
}

// AI modified: follow growing replies only while the reader stays near the bottom.
let lastScrollTop = 0;
function trackScroll() {
  const panel = feed.value;
  if (!panel) return;
  const distance = panel.scrollHeight - panel.scrollTop - panel.clientHeight;
  if (distance < 32) isFollowing.value = true;
  else if (panel.scrollTop < lastScrollTop) isFollowing.value = false;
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
  [() => lastRun.value?.id, tab, phase, replies, () => lastRun.value?.steps.length],
  ([id, section], [previousId, previousSection]) => {
    if (!isOpen.value) return;
    // A token can arrive after an upward gesture but before the browser dispatches scroll.
    if (id === previousId && section === previousSection) {
      trackScroll();
      if (!isFollowing.value) return;
    }
    void nextTick(followLatest);
  },
);
function close(next: boolean) {
  if (!next && canClose.value) isOpen.value = false;
}
</script>

<template>
  <Sheet :open="isOpen" @update:open="close">
    <SheetContent
      overlay-class="shell-overlay"
      :show-close-button="false"
      class="shell-theme shell-drawer gap-0 bg-card p-0 shadow-[var(--shell-shadow-popover)] sm:max-w-[520px]"
      @close-auto-focus.prevent="emit('close')"
      @escape-key-down="!canClose && $event.preventDefault()"
      @interact-outside="!canClose && $event.preventDefault()"
    >
      <div class="flex shrink-0 items-center gap-3 border-b border-border/70 px-5 py-3.5">
        <div
          class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15"
        >
          <Sparkles class="size-4.5" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1">
          <SheetTitle class="text-sm leading-5 font-semibold text-foreground">
            {{ t('shell.ai.title') }}
          </SheetTitle>
          <SheetDescription class="mt-0.5 truncate text-xs text-muted-foreground">
            {{ model === 'mock' ? t('shell.ai.demo') : model }}
          </SheetDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          :disabled="isBusy || isSaving"
          @click="
            newConversation();
            tab = 'chat';
            operation = undefined;
          "
        >
          <Plus aria-hidden="true" />
          {{ t('shell.ai.newChat') }}
        </Button>
        <Button
          v-if="canClose"
          variant="ghost"
          size="icon-sm"
          class="size-9 text-muted-foreground hover:text-foreground md:size-8"
          :aria-label="t('common.close')"
          @click="close(false)"
        >
          <X class="size-4" aria-hidden="true" />
        </Button>
      </div>

      <Tabs v-model="tab" class="flex min-h-0 flex-1 flex-col">
        <div class="shrink-0 border-b border-border/60 px-5 py-2.5">
          <TabsList class="grid h-9 w-full grid-cols-2 rounded-lg border-b-0 bg-secondary/75 p-1">
            <TabsTrigger
              value="chat"
              class="h-7 justify-center rounded-md text-xs font-medium text-muted-foreground transition-colors data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
            >
              {{ t('shell.ai.chat') }}
            </TabsTrigger>
            <TabsTrigger
              value="history"
              :disabled="isBusy || isSaving"
              class="h-7 justify-center rounded-md text-xs font-medium text-muted-foreground transition-colors data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
            >
              {{ t('shell.ai.history') }}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="history" class="min-h-0 flex-1 bg-background/40 p-4 sm:p-5">
          <AiRunHistory :tools="availableTools" @open="selectConversation" @repeat="repeat" />
        </TabsContent>

        <TabsContent value="chat" class="relative flex min-h-0 flex-1 flex-col">
          <div v-if="hasListError" class="shrink-0 border-b border-border/60 px-5 py-2.5">
            <Alert variant="destructive" class="items-center">
              <AlertCircle aria-hidden="true" />
              <AlertDescription class="flex items-center justify-between gap-2">
                <span>{{ t('shell.ai.loadError') }}</span>
                <Button size="sm" variant="outline" :disabled="isListing" @click="refetch()">
                  {{ t('shell.ai.retry') }}
                </Button>
              </AlertDescription>
            </Alert>
          </div>

          <div
            v-else-if="conversationOptions.length"
            class="flex shrink-0 items-center gap-1.5 border-b border-border/60 bg-muted/20 px-5 py-2"
          >
            <Select
              :model-value="conversation?.id ?? ''"
              :disabled="isBusy || isSaving"
              @update:model-value="selectConversation"
            >
              <SelectTrigger
                class="h-9 min-w-0 flex-1 text-xs md:h-8"
                :aria-label="t('shell.ai.conversations')"
              >
                <SelectValue class="truncate" :placeholder="t('shell.ai.conversations')" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                :collision-padding="8"
                class="shell-theme shell-popover"
              >
                <SelectItem
                  v-for="entry in conversationOptions"
                  :key="entry.id"
                  class="max-w-[75vw]"
                  :value="entry.id"
                >
                  <span class="line-clamp-2">{{ entry.title }}</span>
                </SelectItem>
              </SelectContent>
            </Select>

            <template v-if="threads && threads.total > 20">
              <Button
                variant="ghost"
                size="sm"
                :disabled="conversationPage <= 1 || isListing"
                @click="conversationPage--"
              >
                {{ t('shell.ai.previous') }}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :disabled="conversationPage * 20 >= threads.total || isListing"
                @click="conversationPage++"
              >
                {{ t('shell.ai.next') }}
              </Button>
            </template>

            <template v-if="conversation">
              <Button
                variant="ghost"
                size="icon-sm"
                class="size-8 text-muted-foreground hover:text-foreground"
                :disabled="isBusy || isSaving"
                :aria-label="t('shell.ai.rename')"
                @click="
                  title = conversation.title;
                  operation = 'rename';
                  saveFailed = false;
                "
              >
                <PenLine aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                class="size-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                :disabled="isBusy || isSaving"
                :aria-label="t('shell.ai.remove')"
                @click="
                  operation = 'delete';
                  saveFailed = false;
                "
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </template>
          </div>

          <div
            v-if="operation"
            class="shrink-0 space-y-2 border-b px-5 py-2.5"
            :class="
              operation === 'delete'
                ? 'border-destructive/20 bg-destructive/6'
                : 'border-border/70 bg-muted/30'
            "
          >
            <div class="flex flex-wrap items-center gap-2">
              <Input
                v-if="operation === 'rename'"
                :model-value="title"
                @update:model-value="title = String($event)"
                class="min-w-40 flex-1 bg-card"
                maxlength="128"
                :aria-label="t('shell.ai.rename')"
                @keydown.enter="title.trim() && save()"
              />
              <p v-else class="flex-1 text-xs font-medium text-destructive">
                {{ t('shell.ai.confirmDelete') }}
              </p>
              <div class="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  :disabled="isSaving"
                  @click="operation = undefined"
                >
                  {{ t('shell.ai.back') }}
                </Button>
                <Button
                  size="sm"
                  :variant="operation === 'delete' ? 'destructive' : 'default'"
                  :disabled="isSaving || (operation === 'rename' && !title.trim())"
                  @click="save"
                >
                  <LoaderCircle v-if="isSaving" class="animate-spin" aria-hidden="true" />
                  {{ operation === 'rename' ? t('shell.ai.save') : t('shell.ai.remove') }}
                </Button>
              </div>
            </div>
            <Alert v-if="saveFailed" variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>{{ t('shell.ai.loadError') }}</AlertDescription>
            </Alert>
          </div>

          <div
            ref="feed"
            role="region"
            :aria-label="t('shell.ai.chat')"
            @scroll.passive="trackScroll"
            class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-background/40 px-4 py-4 [overflow-wrap:anywhere] [scrollbar-width:thin] sm:px-5"
          >
            <div
              v-if="!conversation && !isBusy && !error"
              class="flex h-full min-h-fit flex-col items-center justify-center gap-5 py-6 text-center"
            >
              <div class="flex flex-col items-center gap-2.5">
                <div
                  class="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15"
                >
                  <Sparkles class="size-6" aria-hidden="true" />
                </div>
                <h3 class="text-lg font-semibold tracking-tight text-foreground">
                  {{ t('shell.ai.empty') }}
                </h3>
                <p class="max-w-xs text-xs leading-5 text-muted-foreground">
                  {{ t('shell.ai.hint') }}
                </p>
              </div>
              <div class="flex w-full flex-col gap-2">
                <Button
                  v-for="item in quickPrompts"
                  :key="item.key"
                  variant="ghost"
                  class="group h-auto min-h-11 w-full justify-start gap-2.5 rounded-xl border border-border/80 bg-card px-3.5 py-2.5 text-left text-xs font-normal whitespace-normal text-foreground shadow-2xs transition-colors hover:border-primary/35 hover:bg-accent/50"
                  @click="draft = t('shell.ai.' + item.key)"
                >
                  <component
                    :is="item.icon"
                    class="size-4 shrink-0 text-primary/80 transition-colors group-hover:text-primary"
                    aria-hidden="true"
                  />
                  <span class="min-w-0 flex-1 leading-5">{{ t('shell.ai.' + item.key) }}</span>
                  <ArrowRight
                    class="size-3.5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Button>
              </div>
            </div>

            <template v-for="run in conversation?.runs" :key="run.id">
              <p
                class="ml-auto w-fit max-w-[86%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-sm leading-6 whitespace-pre-wrap text-primary-foreground shadow-2xs"
              >
                {{ run.goal }}
              </p>

              <AiStepList
                v-if="run.steps.length"
                :steps="run.steps"
                :run-status="run.status"
                :active="isBusy && run.id === lastRun?.id"
                :waiting-approval="phase === 'approval' && run.id === lastRun?.id"
              />

              <template v-for="(message, index) in repliesFor(run.id)" :key="index">
                <div class="flex items-start gap-2.5">
                  <div
                    class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
                    aria-hidden="true"
                  >
                    <Sparkles class="size-3.5" />
                  </div>
                  <div
                    class="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-border/65 bg-card px-3.5 py-2.5 shadow-2xs"
                  >
                    <AiMarkdown
                      :text="message.text"
                      :streaming="phase === 'streaming' && message.streaming"
                    />
                  </div>
                </div>
              </template>

              <div
                v-if="run.status === 'cancelled' || run.status === 'limit'"
                class="flex items-center pl-8"
              >
                <Badge variant="outline" :class="runStatusBadgeClass(run.status)">
                  {{ t('shell.ai.' + run.status) }}
                </Badge>
              </div>
            </template>

            <div
              v-if="isThinking"
              role="status"
              class="ai-thinking flex items-center gap-2.5 text-sm"
            >
              <div
                class="grid size-6 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
              >
                <Sparkles class="size-3.5" aria-hidden="true" />
              </div>
              <span>{{ t('shell.ai.streaming') }}</span>
            </div>
            <AiApprovalCard
              v-if="proposals.length"
              :changes="proposals"
              :busy="phase !== 'approval'"
              @decide="respond"
            />

            <p
              v-else-if="
                isBusy && phase !== 'streaming' && !(phase === 'loading' && replies.length)
              "
              role="status"
              class="flex items-center gap-2 pl-8 text-xs text-muted-foreground"
            >
              <LoaderCircle class="size-3.5 animate-spin text-primary" aria-hidden="true" />
              <span>{{ t('shell.ai.' + phase) }}</span>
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
            <Alert v-if="error" variant="destructive" class="items-center">
              <AlertCircle aria-hidden="true" />
              <AlertDescription class="flex items-center justify-between gap-2">
                <span>{{ error }}</span>
                <Button
                  v-if="pending || draft || error === t('shell.ai.loadError')"
                  size="sm"
                  variant="outline"
                  :disabled="isBusy"
                  @click="retry"
                >
                  {{ t('shell.ai.retry') }}
                </Button>
              </AlertDescription>
            </Alert>

            <div
              v-else-if="pending && !isBusy"
              class="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-foreground"
            >
              <span class="flex items-center gap-2">
                <RotateCcw
                  class="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span>
                  {{
                    t('shell.ai.resumeProgress', {
                      count: pending.steps.filter((step) => step.finishedAt).length,
                    })
                  }}
                </span>
              </span>
              <Button size="sm" @click="start(true)">{{ t('shell.ai.resume') }}</Button>
            </div>
          </div>

          <div
            class="relative shrink-0 border-t border-border/70 bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5"
          >
            <Button
              v-if="!isFollowing"
              type="button"
              size="sm"
              variant="outline"
              class="absolute bottom-[calc(100%+0.75rem)] left-1/2 z-10 h-9 -translate-x-1/2 rounded-full border-border/80 bg-card px-3.5 text-xs shadow-md"
              @click="followLatest"
            >
              <ArrowDown class="size-3.5 text-primary" aria-hidden="true" />
              {{ t('shell.ai.latest') }}
            </Button>
            <div
              class="rounded-xl border border-border bg-background/70 p-2 transition-colors focus-within:border-ring focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/25"
            >
              <Textarea
                :model-value="draft"
                @update:model-value="draft = String($event)"
                :disabled="isBusy || !!pending || isSaving"
                :placeholder="t('shell.ai.input')"
                maxlength="6000"
                rows="2"
                class="max-h-36 min-h-14 resize-none border-none bg-transparent px-1.5 py-1 shadow-none focus-visible:ring-0 disabled:bg-transparent dark:bg-transparent dark:disabled:bg-transparent"
                @keydown="keydown"
              />
              <div class="mt-1 flex items-center justify-between gap-2">
                <Select
                  :model-value="mode"
                  @update:model-value="mode = $event === 'read' ? 'read' : 'execute'"
                  :disabled="isBusy || !!pending"
                >
                  <SelectTrigger
                    class="h-10 rounded-lg border-0 bg-secondary/75 px-2.5 text-xs font-medium text-foreground shadow-none hover:bg-secondary md:h-8"
                    :aria-label="t('shell.ai.mode')"
                  >
                    <Eye
                      v-if="mode === 'read'"
                      class="size-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Zap v-else class="size-3.5 text-primary" aria-hidden="true" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="top"
                    :collision-padding="8"
                    class="shell-theme shell-popover"
                  >
                    <SelectItem value="read">{{ t('shell.ai.read') }}</SelectItem>
                    <SelectItem value="execute">{{ t('shell.ai.execute') }}</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  v-if="isBusy || pending"
                  size="sm"
                  variant="secondary"
                  class="h-9 rounded-lg px-3 md:h-8"
                  :disabled="['loading', 'writing', 'stopping'].includes(phase)"
                  @click="stop"
                >
                  <Square aria-hidden="true" />
                  {{ t('shell.ai.stop') }}
                </Button>
                <Button
                  v-else
                  size="sm"
                  :disabled="!draft.trim() || isSaving"
                  class="h-9 rounded-lg px-3 md:h-8"
                  @click="start()"
                >
                  <SendHorizontal aria-hidden="true" />
                  {{ t('shell.ai.send') }}
                </Button>
              </div>
            </div>
            <p v-if="model !== 'mock'" class="mt-2 text-[11px] leading-4 text-muted-foreground/85">
              {{ t('shell.ai.privacy') }}
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </SheetContent>
  </Sheet>
</template>

<style scoped>
.ai-thinking span {
  color: var(--muted-foreground);
}
@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  .ai-thinking span {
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
