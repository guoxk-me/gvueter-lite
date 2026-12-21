<script setup lang="ts">
import { computed, ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { AlertCircle, History, RotateCcw, Search } from '@lucide/vue';
import { useQueryRuntime } from '@/query/runtime';
import { aiQueryKeys, searchRuns, type AiRun } from '@/api/ai';
import type { AssistantTool } from '@/composables/agent-tools/registry';
import { useAppI18n } from '@/locales';
import { formatDateTime } from '@/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatToolLabel, runStatusBadgeClass } from './tool-labels';

defineEmits<{ repeat: [run: AiRun]; open: [id: string] }>();
const { t, locale } = useAppI18n();
const runtime = useQueryRuntime();
defineProps<{ tools: AssistantTool[] }>();
const search = ref(''),
  q = ref(''),
  tool = ref('all'),
  days = ref('all'),
  page = ref(1);

const filters = computed(() => ({
  q: q.value || undefined,
  toolName: tool.value === 'all' ? undefined : tool.value,
  days: days.value === 'all' ? undefined : Number(days.value),
  page: page.value,
  pageSize: 10,
}));
const {
  data: history,
  isPending,
  isError,
  isFetching,
  refetch,
} = useQuery({
  queryKey: computed(() => [
    ...aiQueryKeys.history(runtime.identity.value?.context ?? ''),
    filters.value,
  ]),
  queryFn: ({ signal }) => searchRuns(filters.value, signal),
});
const totalPages = computed(() => Math.max(1, Math.ceil((history.value?.total ?? 0) / 10)));

function submit() {
  page.value = 1;
  q.value = search.value.trim();
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3">
    <div class="flex gap-2">
      <Input
        :model-value="search"
        @update:model-value="search = String($event)"
        class="h-9 md:h-8"
        :placeholder="t('shell.ai.search')"
        maxlength="200"
        @keydown.enter="submit"
      />
      <Button
        variant="secondary"
        class="h-9 shrink-0 px-3 md:h-8"
        :aria-label="t('shell.ai.filter')"
        @click="submit"
      >
        <Search aria-hidden="true" />
      </Button>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <Select
        :model-value="tool"
        @update:model-value="
          tool = String($event);
          page = 1;
        "
      >
        <SelectTrigger class="h-10 w-full min-w-0 text-xs md:h-8" :aria-label="t('shell.ai.tool')">
          <SelectValue class="truncate" />
        </SelectTrigger>
        <SelectContent position="popper" :collision-padding="8" class="shell-theme shell-popover">
          <SelectItem value="all">{{ t('shell.ai.all') }}</SelectItem>
          <SelectItem v-for="entry in tools" :key="entry.name" :value="entry.name">
            {{ formatToolLabel(entry.name, t) }}
          </SelectItem>
        </SelectContent>
      </Select>

      <Select
        :model-value="days"
        @update:model-value="
          days = String($event);
          page = 1;
        "
      >
        <SelectTrigger class="h-10 w-full text-xs md:h-8" :aria-label="t('shell.ai.time')">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" :collision-padding="8" class="shell-theme shell-popover">
          <SelectItem value="all">{{ t('shell.ai.anyTime') }}</SelectItem>
          <SelectItem v-for="n in [7, 30, 90]" :key="n" :value="String(n)">
            {{ t('shell.ai.days', { days: n }) }}
          </SelectItem>
        </SelectContent>
      </Select>
    </div>

    <div v-if="isPending" class="space-y-2.5">
      <div
        v-for="idx in 3"
        :key="idx"
        class="space-y-2 rounded-xl border border-border/60 bg-card p-3.5"
      >
        <div class="flex items-center justify-between">
          <Skeleton class="h-3.5 w-28" />
          <Skeleton class="h-5 w-14 rounded-full" />
        </div>
        <Skeleton class="h-4 w-3/4" />
        <Skeleton class="h-3.5 w-full" />
      </div>
    </div>

    <Alert v-else-if="isError" variant="destructive" class="items-center">
      <AlertCircle aria-hidden="true" />
      <AlertDescription class="flex items-center justify-between gap-2">
        <span>{{ t('shell.ai.loadError') }}</span>
        <Button size="sm" variant="outline" :disabled="isFetching" @click="refetch()">
          {{ t('shell.ai.retry') }}
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="!history?.total"
      class="flex flex-1 flex-col items-center justify-center gap-2.5 py-10 text-center text-muted-foreground"
    >
      <div class="grid size-11 place-items-center rounded-2xl bg-muted/70 text-muted-foreground">
        <History class="size-5 opacity-70" aria-hidden="true" />
      </div>
      <p class="text-xs">{{ t('shell.ai.noHistory') }}</p>
    </div>

    <div v-else class="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
      <article
        v-for="run in history.records"
        :key="run.id"
        class="space-y-2 rounded-xl border border-border/70 bg-card p-3.5 shadow-2xs transition-colors hover:border-border [overflow-wrap:anywhere]"
      >
        <div class="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <time>{{ formatDateTime(run.startedAt, locale, 'compact') }}</time>
          <!-- AI modified: only conversation details contain the completed step count. -->
          <Badge variant="outline" :class="runStatusBadgeClass(run.status)">
            {{ t('shell.ai.' + run.status) }}
          </Badge>
        </div>

        <h3 class="text-sm leading-snug font-medium text-foreground">
          {{ run.title || run.goal }}
        </h3>
        <p
          v-if="run.summary && run.summary !== (run.title || run.goal)"
          class="line-clamp-3 text-xs leading-5 text-muted-foreground"
        >
          {{ run.summary }}
        </p>

        <div v-if="run.tags.length" class="flex flex-wrap gap-1">
          <Badge
            v-for="tag in run.tags"
            :key="tag"
            variant="secondary"
            class="text-[11px] font-normal"
          >
            {{ tag }}
          </Badge>
        </div>

        <div class="flex flex-wrap justify-end gap-1.5 pt-1">
          <Button size="sm" variant="ghost" @click="$emit('open', run.conversationId)">
            {{ t('shell.ai.open') }}
          </Button>
          <Button size="sm" variant="outline" @click="$emit('repeat', run)">
            <RotateCcw aria-hidden="true" />
            {{ t('shell.ai.again') }}
          </Button>
        </div>
      </article>
    </div>

    <div
      v-if="history && history.total > 10"
      class="flex shrink-0 items-center justify-between gap-2 border-t border-border/70 pt-3"
    >
      <Button size="sm" variant="outline" :disabled="page <= 1" @click="page--">
        {{ t('shell.ai.previous') }}
      </Button>
      <span class="text-xs text-muted-foreground">
        {{ t('shell.ai.pageOf', { page, total: totalPages }) }}
      </span>
      <Button size="sm" variant="outline" :disabled="page * 10 >= history.total" @click="page++">
        {{ t('shell.ai.next') }}
      </Button>
    </div>
  </div>
</template>
