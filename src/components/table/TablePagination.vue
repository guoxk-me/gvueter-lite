<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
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

defineProps<{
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
</script>

<template>
  <!-- AI modified: a sticky footer keeps long-page navigation reachable without covering the final row. -->
  <div
    data-slot="table-pagination"
    class="z-10 flex flex-wrap items-center justify-between gap-2 border-t border-border/45 bg-card py-3"
    :class="sticky && 'sticky bottom-0'"
  >
    <div
      class="flex min-h-10 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-5 text-muted-foreground sm:min-h-5"
    >
      <span role="status">
        <template v-if="isLoading">{{ t('table.pagination.loading') }}</template>
        <template v-else-if="isUnavailable">{{ t('table.pagination.unavailable') }}</template>
        <template v-else>{{ t('table.pagination.totalRecords', { total }) }}</template>
      </span>
      <template v-if="!isLoading && !isUnavailable">
        <span aria-hidden="true">·</span>
        <TablePageJump
          :page="page"
          :page-count="pageCount"
          :disabled="isFetching || isUnavailable"
          @navigate="emit('goToPage', $event)"
        />
        <span class="hidden sm:inline" aria-hidden="true">·</span>
        <span v-if="hasError">{{ t('table.pagination.refreshFailedLast') }}</span>
        <span v-else class="basis-full sm:basis-auto">
          {{ t('table.pagination.range', { first: firstRecord, last: lastRecord }) }}
          <span v-if="selectedCount">
            · {{ t('table.pagination.selectedInline', { count: selectedCount }) }}</span
          >
        </span>
      </template>
    </div>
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
      >
      <!-- AI modified: Reka computes the page range for both desktop and compact navigation. -->
      <Pagination
        class="mx-0 w-auto justify-start"
        :page="page"
        :total="Math.max(1, total)"
        :items-per-page="pageSize"
        :sibling-count="1"
        show-edges
        :aria-label="t('table.pagination.navLabel')"
        :disabled="isFetching || isUnavailable"
        @update:page="emit('goToPage', $event)"
      >
        <PaginationContent v-slot="{ items }">
          <PaginationPrevious
            :aria-label="t('table.pagination.prev')"
            :disabled="isFetching || isUnavailable || page <= 1"
            class="min-h-11 px-3! md:min-h-8 md:px-2.5!"
            >{{ t('table.pagination.prev') }}</PaginationPrevious
          >
          <template v-if="isWidePager">
            <template
              v-for="(item, index) in items"
              :key="item.type === 'page' ? item.value : 'ellipsis-' + index"
            >
              <PaginationItem
                v-if="item.type === 'page'"
                :value="item.value"
                :is-active="item.value === page"
                :aria-label="t('table.pagination.pageNumberLabel', { page: item.value })"
                :aria-current="item.value === page ? 'page' : undefined"
                size="sm"
                class="min-w-7 px-2"
                >{{ item.value }}</PaginationItem
              >
              <PaginationEllipsis v-else :index="index" aria-hidden="true">…</PaginationEllipsis>
            </template>
          </template>
          <PaginationNext
            :aria-label="t('table.pagination.next')"
            :disabled="isFetching || isUnavailable || page * pageSize >= total"
            class="min-h-11 px-3! md:min-h-8 md:px-2.5!"
            >{{ t('table.pagination.next') }}</PaginationNext
          >
        </PaginationContent>
      </Pagination>
    </div>
  </div>
</template>
