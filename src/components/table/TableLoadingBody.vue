<script setup lang="ts" generic="T extends object">
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import type { DataTableColumn } from './types';
import type { useFixedColumns } from './use-fixed-columns';

const props = defineProps<{
  leaves: readonly DataTableColumn<T>[];
  loadingRowCount: number;
  selectable: boolean;
  hasDetails: boolean;
  showIndex?: boolean;
  fixedColumns: ReturnType<typeof useFixedColumns<T>>;
}>();
// AI modified: skeleton cells share the live column geometry so loading preserves pinned offsets.
const {
  hasLeftFixed,
  hasMobileLeftFixed,
  leadingCellStyle,
  leadingWidths,
  fixedEdge,
  columnStyle,
} = props.fixedColumns;
</script>

<template>
  <TableBody aria-hidden="true">
    <TableRow
      v-for="rowIndex in loadingRowCount"
      :key="rowIndex"
      data-slot="table-skeleton-row"
      style="height: var(--table-row-height, 44px)"
    >
      <TableCell
        v-if="selectable"
        :data-fixed="hasLeftFixed ? 'left' : undefined"
        :data-mobile-fixed="hasMobileLeftFixed || undefined"
        :style="leadingCellStyle(leadingWidths.selectLeft, 48)"
        :class="['w-12 text-center', hasLeftFixed && 'pinned-cell bg-card']"
        ><Skeleton class="mx-auto size-4 motion-reduce:animate-none"
      /></TableCell>
      <TableCell
        v-if="hasDetails"
        :data-fixed="hasLeftFixed ? 'left' : undefined"
        :data-mobile-fixed="hasMobileLeftFixed || undefined"
        :style="leadingCellStyle(leadingWidths.detailLeft, 68)"
        :class="[hasLeftFixed && 'pinned-cell bg-card']"
        ><Skeleton class="size-4 motion-reduce:animate-none"
      /></TableCell>
      <TableCell
        v-if="showIndex"
        :data-fixed="hasLeftFixed ? 'left' : undefined"
        :data-mobile-fixed="hasMobileLeftFixed || undefined"
        :style="leadingCellStyle(leadingWidths.indexLeft, 52)"
        :class="['w-[52px] text-center', hasLeftFixed && 'pinned-cell bg-card']"
        ><Skeleton class="mx-auto h-4 w-6 motion-reduce:animate-none"
      /></TableCell>
      <TableCell
        v-for="column in leaves"
        :key="column.id"
        :data-fixed="column.fixed"
        :data-fixed-edge="fixedEdge(column)"
        :data-mobile-fixed="column.fixedOnMobile"
        :style="columnStyle(column)"
        :class="[column.fixed && 'pinned-cell bg-card']"
        ><Skeleton class="h-4 w-3/4 motion-reduce:animate-none"
      /></TableCell>
    </TableRow>
  </TableBody>
</template>
