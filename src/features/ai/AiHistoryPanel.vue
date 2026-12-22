<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { ArrowLeft, LoaderCircle, MessageSquare, PenLine, Trash2 } from '@lucide/vue';
import { deleteConversation, renameConversation, type AiRun } from '@/api/ai';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAppI18n } from '@/locales';
import { formatDateTime } from '@/utils';
import AiIconButton from './AiIconButton.vue';
import AiRunHistory from './AiRunHistory.vue';
import type { useAiAssistant } from './use-ai-assistant';

const props = defineProps<{ assistant: ReturnType<typeof useAiAssistant> }>();
const emit = defineEmits<{ back: []; open: [id: string]; repeat: [run: AiRun] }>();
const saving = defineModel<boolean>('saving', { required: true });
const { t, locale } = useAppI18n();
const { conversation, conversations, conversationPage, availableTools } = props.assistant;
const { data: threads, isError, isFetching, refetch } = conversations;
const query = ref('');
const title = ref('');
const edit = ref<{ id: string; action: 'rename' | 'delete' }>();
const failed = ref(false);
const panel = useTemplateRef('panel');
const matches = computed(() =>
  (threads.value?.records ?? []).filter((row) =>
    row.title.toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
);
function begin(id: string, name: string, action: 'rename' | 'delete') {
  title.value = name;
  edit.value = { id, action };
  failed.value = false;
  void nextTick(() => panel.value?.querySelector<HTMLInputElement>('[data-rename]')?.select());
}
function back() {
  if (saving.value) return;
  if (edit.value) edit.value = undefined;
  else emit('back');
}
// AI modified: operate on the chosen row without switching away from the active draft.
async function save() {
  if (!edit.value || saving.value) return;
  const { id, action } = edit.value;
  if (action === 'rename' && !title.value.trim()) return;
  saving.value = true;
  failed.value = false;
  try {
    if (action === 'rename') {
      const updated = await renameConversation(id, title.value.trim());
      if (conversation.value?.id === id) conversation.value.title = updated.title;
    } else {
      await deleteConversation(id);
      if (conversation.value?.id === id) props.assistant.newConversation();
      if (threads.value?.records.length === 1 && conversationPage.value > 1)
        conversationPage.value--;
    }
    edit.value = undefined;
    await refetch();
  } catch {
    failed.value = true;
  } finally {
    saving.value = false;
  }
}
defineExpose({ back });
</script>
<template>
  <div
    ref="panel"
    data-ai-history
    class="absolute inset-0 z-10 flex flex-col bg-card"
    @keydown.esc.stop.prevent="back"
  >
    <Tabs default-value="threads" class="flex min-h-0 flex-1 flex-col gap-3">
      <div class="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <AiIconButton :label="t('shell.ai.back')" :disabled="saving" @click="back"
          ><ArrowLeft
        /></AiIconButton>
        <TabsList class="h-8">
          <TabsTrigger value="threads" :disabled="saving">{{ t('shell.ai.threads') }}</TabsTrigger>
          <TabsTrigger value="runs" :disabled="!!edit || saving">{{
            t('shell.ai.history')
          }}</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="runs" class="mt-0 min-h-0 flex-1 px-3 pb-3"
        ><AiRunHistory
          :tools="availableTools"
          @open="emit('open', $event)"
          @repeat="emit('repeat', $event)"
      /></TabsContent>
      <TabsContent value="threads" class="mt-0 flex min-h-0 flex-1 flex-col gap-2 px-3 pb-3">
        <Input
          :model-value="query"
          @update:model-value="query = String($event)"
          :disabled="!!edit || saving"
          :placeholder="t('shell.ai.threadSearch')"
          :aria-label="t('shell.ai.threadSearch')"
          class="h-8"
        />
        <div v-if="isError" role="alert" class="text-sm">
          {{ t('shell.ai.loadError') }}
          <Button size="sm" :disabled="isFetching" @click="refetch()">{{
            t('shell.ai.retry')
          }}</Button>
        </div>
        <p v-else-if="!matches.length" class="py-8 text-center text-xs text-muted-foreground">
          {{ t(isFetching ? 'common.loading' : 'shell.ai.noHistory') }}
        </p>
        <div v-else class="min-h-0 flex-1 space-y-1 overflow-y-auto">
          <div
            v-for="entry in matches"
            :key="entry.id"
            class="group rounded-lg px-2 py-1.5 hover:bg-muted/60"
            :class="{
              'bg-primary/6 shadow-[inset_2px_0_var(--primary)]': entry.id === conversation?.id,
            }"
          >
            <div v-if="entry.id === edit?.id" class="space-y-2">
              <Input
                v-if="edit.action === 'rename'"
                :model-value="title"
                @update:model-value="title = String($event)"
                data-rename
                :disabled="saving"
                maxlength="128"
                :aria-label="t('shell.ai.rename')"
                @keydown.enter="!$event.isComposing && save()"
              />
              <p v-else class="text-sm break-all">
                <strong>{{ entry.title }}</strong> · {{ t('shell.ai.confirmDelete') }}
              </p>
              <p v-if="failed" role="alert" class="text-xs text-destructive">
                {{ t('shell.ai.loadError') }}
              </p>
              <div class="flex justify-end gap-1">
                <Button size="sm" variant="ghost" :disabled="saving" @click="back">{{
                  t('shell.ai.back')
                }}</Button>
                <Button
                  size="sm"
                  :variant="edit.action === 'delete' ? 'destructive' : 'default'"
                  :disabled="saving || (edit.action === 'rename' && !title.trim())"
                  @click="save"
                >
                  <LoaderCircle v-if="saving" class="animate-spin" />{{
                    t(edit.action === 'rename' ? 'shell.ai.save' : 'shell.ai.remove')
                  }}
                </Button>
              </div>
            </div>
            <div v-else class="flex items-center">
              <Button
                variant="ghost"
                class="h-auto min-w-0 flex-1 justify-start px-1 py-1 text-left hover:bg-transparent"
                :disabled="!!edit || saving"
                :aria-current="entry.id === conversation?.id"
                @click="emit('open', entry.id)"
              >
                <MessageSquare
                  :class="entry.id === conversation?.id ? 'text-primary' : 'text-muted-foreground'"
                />
                <span class="min-w-0 truncate"
                  >{{ entry.title
                  }}<time class="mt-0.5 block text-[11px] font-normal text-muted-foreground">{{
                    formatDateTime(entry.updatedAt, locale, 'compact')
                  }}</time></span
                >
              </Button>
              <div
                class="flex group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
              >
                <AiIconButton
                  :label="t('shell.ai.rename')"
                  :disabled="!!edit || saving"
                  @click="begin(entry.id, entry.title, 'rename')"
                  ><PenLine
                /></AiIconButton>
                <AiIconButton
                  :label="t('shell.ai.remove')"
                  :disabled="!!edit || saving"
                  @click="begin(entry.id, entry.title, 'delete')"
                  ><Trash2
                /></AiIconButton>
              </div>
            </div>
          </div>
        </div>
        <div
          v-if="threads && threads.total > 20"
          class="mt-auto flex items-center justify-between text-xs"
        >
          <Button
            variant="ghost"
            size="sm"
            :disabled="conversationPage <= 1 || !!edit || isFetching || saving"
            @click="conversationPage--"
            >{{ t('shell.ai.previous') }}</Button
          >
          {{ conversationPage }} / {{ Math.ceil(threads.total / 20) }}
          <Button
            variant="ghost"
            size="sm"
            :disabled="conversationPage * 20 >= threads.total || !!edit || isFetching || saving"
            @click="conversationPage++"
            >{{ t('shell.ai.next') }}</Button
          >
        </div>
      </TabsContent>
    </Tabs>
  </div>
</template>
