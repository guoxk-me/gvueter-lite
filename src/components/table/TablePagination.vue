<script setup lang="ts">
import { computed } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';
import TablePageJump from './TablePageJump.vue';
import { useAppI18n } from '@/locales';

const props = defineProps<{
  page: number;
  pageSize: number;
  pageCount: number;
  pageSizeOptions: readonly number[];
  total: number;
  firstRecord: number;
  lastRecord: number;
  selectedCount: number;
  isLoading: boolean;
  isFetching: boolean;
  isUnavailable: boolean;
  hasError: boolean;
  sticky: boolean;
}>();

const emit = defineEmits<{
  goToPage: [page: number];
  setPageSize: [size: unknown];
}>();

const { t } = useAppI18n();
const isWidePager = useMediaQuery('(min-width: 640px)');

type PageItem = number | 'ellipsis-start' | 'ellipsis-end';
const visiblePageItems = computed<PageItem[]>(() => {
  const count = props.pageCount;
  const current = props.page;
  if (count <= 5) return Array.from({ length: count }, (_, idx) => idx + 1);
  if (current <= 3) return [1, 2, 3, 4, 'ellipsis-end', count];
  if (current >= count - 2) return [1, 'ellipsis-start', count - 3, count - 2, count - 1, count];
  return [1, 'ellipsis-start', current - 1, current, current + 1, 'ellipsis-end', count];
});
</script>

<template>
  <!-- AI modified: a sticky footer keeps long-page navigation reachable without covering the final row. -->
  <div
    data-slot="table-pagination"
    class="z-10 flex flex-wrap items-center justify-between gap-2 border-t border-border/45 bg-card py-3"
    :class="sticky && 'sticky bottom-0'"
  >
    <p role="status" class="min-h-10 text-xs leading-5 text-muted-foreground sm:min-h-5">
      <template v-if="isLoading">{{ t('table.pagination.loading') }}</template>
      <template v-else-if="isUnavailable">{{ t('table.pagination.unavailable') }}</template>
      <template v-else
        >{{ t('table.pagination.totalRecords', { total }) }} ·
        <TablePageJump
          :page="page"
          :page-count="pageCount"
          :disabled="isFetching || isUnavailable"
          @navigate="emit('goToPage', $event)"
        /><br class="sm:hidden" /><span class="hidden sm:inline"> · </span
        ><span v-if="hasError">{{ t('table.pagination.refreshFailedLast') }}</span
        ><template v-else
          >{{ t('table.pagination.range', { first: firstRecord, last: lastRecord })
          }}<span v-if="selectedCount">
            · {{ t('table.pagination.selectedInline', { count: selectedCount }) }}</span
          ></template
        ></template
      >
    </p>
    <!-- AI modified: page controls wrap on narrow example and business pages instead of widening the canvas. -->
    <div class="flex flex-wrap items-center gap-1.5">
      <Select
        :disabled="isFetching || isUnavailable"
        :model-value="String(pageSize)"
        @update:model-value="emit('setPageSize', $event)"
        ><SelectTrigger
          :aria-label="t('table.pagination.pageSizeLabel')"
          class="min-h-11 md:min-h-8"
          ><SelectValue>{{
            t('table.pagination.pageSizeOption', { size: pageSize })
          }}</SelectValue></SelectTrigger
        ><SelectContent position="popper" :collision-padding="8"
          ><SelectGroup
            ><SelectItem v-for="size in pageSizeOptions" :key="size" :value="String(size)">{{
              t('table.pagination.pageSizeOption', { size })
            }}</SelectItem></SelectGroup
          ></SelectContent
        ></Select
      ><Button
        variant="ghost"
        class="text-muted-foreground hover:bg-secondary hover:text-foreground"
        :disabled="isFetching || isUnavailable || page <= 1"
        @click="emit('goToPage', page - 1)"
        >{{ t('table.pagination.prev') }}</Button
      >
      <div
        v-if="isWidePager"
        class="flex items-center gap-1"
        role="group"
        :aria-label="t('table.pagination.navLabel')"
      >
        <template v-for="item in visiblePageItems" :key="item">
          <span
            v-if="typeof item !== 'number'"
            data-slot="pagination-ellipsis"
            aria-hidden="true"
            class="px-1 text-xs text-muted-foreground select-none"
            >…</span
          >
          <Button
            v-else
            type="button"
            variant="ghost"
            size="sm"
            class="min-w-7 px-2 text-xs"
            :class="
              item === page
                ? 'bg-accent font-semibold text-accent-foreground hover:bg-accent'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            "
            :aria-label="t('table.pagination.pageNumberLabel', { page: item })"
            :aria-current="item === page ? 'page' : undefined"
            :disabled="isFetching || isUnavailable"
            @click="emit('goToPage', item)"
            >{{ item }}</Button
          >
        </template>
      </div>
      <Button
        variant="ghost"
        class="text-muted-foreground hover:bg-secondary hover:text-foreground"
        :disabled="isFetching || isUnavailable || page * pageSize >= total"
        @click="emit('goToPage', page + 1)"
        >{{ t('table.pagination.next') }}</Button
      >
    </div>
  </div>
</template>
