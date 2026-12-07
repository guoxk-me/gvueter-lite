<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { LoaderCircle, Minimize2, RefreshCw } from '@lucide/vue';
import { useAppI18n } from '@/locales';

defineProps<{ isFullscreen: boolean; enabled: boolean; isLoading: boolean; isFetching: boolean }>();
const emit = defineEmits<{ refresh: []; toggleFullscreen: [] }>();
const { t } = useAppI18n();
</script>

<template>
  <div data-slot="table-toolbar" class="flex flex-wrap items-center justify-between gap-2">
    <div data-slot="table-toolbar-left" class="flex max-w-full flex-wrap items-center gap-2.5">
      <slot />
    </div>
    <div
      data-slot="table-toolbar-right"
      class="inline-flex shrink-0 flex-wrap items-center rounded-lg bg-secondary/80 p-0.5"
    >
      <template v-if="isFullscreen">
        <Button
          type="button"
          variant="ghost"
          class="h-11 gap-1.5 rounded-md px-2.5 text-xs font-medium text-accent-foreground hover:bg-card hover:text-accent-foreground hover:shadow-2xs md:h-7"
          :aria-label="t('table.exitFullscreen')"
          :title="t('table.exitFullscreenTitle')"
          @click="emit('toggleFullscreen')"
        >
          <Minimize2 class="size-3.5" aria-hidden="true" />{{ t('table.exitFullscreen') }}
        </Button>
        <span aria-hidden="true" class="mx-0.5 h-3.5 w-px bg-border/80" />
      </template>
      <slot name="controls" />
      <Button
        type="button"
        variant="ghost"
        class="h-11 gap-1.5 rounded-md px-2.5 text-xs font-medium text-foreground/80 hover:bg-card hover:text-foreground hover:shadow-2xs md:h-7"
        :disabled="!enabled || isFetching"
        @click="emit('refresh')"
        ><component
          :is="isFetching ? LoaderCircle : RefreshCw"
          class="size-3.5"
          :class="isFetching && 'animate-spin motion-reduce:animate-none'"
          aria-hidden="true"
        />{{ t('table.refresh') }}</Button
      >
    </div>
    <!-- AI modified: loading announcements do not insert a new row above the table. -->
    <span role="status" class="sr-only">{{
      isLoading ? t('table.loadingList') : isFetching ? t('table.refreshing') : ''
    }}</span>
  </div>
</template>
