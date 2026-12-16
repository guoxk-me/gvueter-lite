<script setup lang="ts" generic="T extends object">
import { computed, useTemplateRef, watch, type VNodeChild } from 'vue';
import { copyText } from '@/composables/clipboard';
import { toast } from 'vue-sonner';
import { Copy, ArrowDown, ArrowUp, ArrowUpDown, Check, CircleHelp, Minus } from '@lucide/vue';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableHead,
  TableHeader,
  TableRow,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { useAppI18n } from '@/locales';
import ImageThumbnail from '@/components/media/ImageThumbnail.vue';
import { Badge } from '@/components/ui/badge';
import TableCellText from './TableCellText.vue';
import { readCellValue, cellText } from './table-cell';
import type { DataTableColumn, TableDensity, TableSort } from './types';

const props = defineProps<{
  tableLabel: string;
  leaves: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowId: (row: T) => string | number;
  selectedIds: readonly (string | number)[];
  selectable: boolean;
  isAllSelected: boolean;
  hasSelectableRows: boolean;
  isRowSelectable?: (row: T) => boolean;
  getRowLabel?: (row: T) => string;
  density: TableDensity;
  emptyText?: string;
  stickyHeader?: boolean;
  showIndex: boolean;
  indexOffset: number;
  striped: boolean;
  bordered: boolean;
  highlightCurrentRow: boolean;
  currentRowId?: string | number | null;
  isLoading: boolean;
  loadingRowCount: number;
  sort: TableSort | null;
  scrollHeight?: number;
  scrollResetKey: string;
}>();
const emit = defineEmits<{
  sort: [column: DataTableColumn<T>];
  select: [id: string, checked: boolean];
  selectAll: [checked: boolean];
  rowClick: [row: T, event: MouseEvent];
  rowDblclick: [row: T, event: MouseEvent];
}>();
defineSlots<{ [name: `cell-${string}`]: (scope: { row: T; value: unknown }) => VNodeChild }>();
const { t } = useAppI18n();
const viewport = useTemplateRef<HTMLElement>('viewport');
// AI modified: paging and sorting bring the new rows into view while preserving horizontal position.
watch(
  () => props.scrollResetKey,
  () => {
    if (viewport.value) viewport.value.scrollTop = 0;
  },
);
// AI modified: keep column widths readable on phones and scroll within the table.
const minimumTableWidth = computed(() =>
  props.leaves.reduce(
    (width, column) => width + (column.width ?? column.minWidth ?? 72),
    (props.selectable ? 48 : 0) + (props.showIndex ? 52 : 0),
  ),
);
// AI modified: headers and cells share width constraints without forcing flexible columns to equal widths.
function columnStyle(column: DataTableColumn<T>) {
  return {
    width: column.width && `${column.width}px`,
    minWidth: column.minWidth && `${column.minWidth}px`,
    maxWidth: column.maxWidth && `${column.maxWidth}px`,
    textAlign: column.align,
  };
}
const sortStates = {
  none: { icon: ArrowUpDown, hint: 'table.content.sortAscHint' },
  ascending: { icon: ArrowUp, hint: 'table.content.sortDescHint' },
  descending: { icon: ArrowDown, hint: 'table.content.sortClearHint' },
} as const;
function sortState(column: DataTableColumn<T>) {
  if (!props.sort || column.sortField !== props.sort.field) return 'none';
  return props.sort.direction === 'asc' ? 'ascending' : 'descending';
}
const selected = computed(() => new Set(props.selectedIds.map(String)));
const RenderCell = (props: { content: () => VNodeChild }) => props.content();
// AI modified: keep row navigation independent of buttons and checkboxes embedded in cells.
function clickRow(row: T, event: MouseEvent, double = false) {
  if (
    event.target instanceof Element &&
    event.target.closest(
      'a,button,input,select,textarea,label,[role="button"],[role="checkbox"],[role="switch"]',
    )
  )
    return;
  if (double) emit('rowDblclick', row, event);
  else emit('rowClick', row, event);
}
function isCurrentRow(row: T) {
  return (
    props.highlightCurrentRow &&
    props.currentRowId != null &&
    String(props.currentRowId) === String(props.rowId(row))
  );
}
function textMaxWidth(column: DataTableColumn<T>) {
  if (column.maxWidth !== undefined) return column.maxWidth;
  if (column.width !== undefined) return Math.max(48, column.width - 28);
  return undefined;
}
// AI modified: signal success only after the browser accepts the clipboard write.
async function copyCell(text: string) {
  if (await copyText(text)) toast.success(t('table.copySuccess'));
  else toast.error(t('table.copyFailed'));
}
</script>
<template>
  <TooltipProvider :delay-duration="200"
    ><div
      ref="viewport"
      data-slot="table-scroll-viewport"
      class="table-scroll relative w-full min-w-0 overflow-auto"
      :data-density="density"
      :data-striped="striped || undefined"
      :data-bordered="bordered || undefined"
      :style="{ maxHeight: scrollHeight && scrollHeight + 'px' }"
    >
      <Table
        :scrollable="false"
        :aria-label="tableLabel"
        :style="{ minWidth: minimumTableWidth + 'px' }"
      >
        <TableHeader :class="stickyHeader && 'sticky top-0 z-25'">
          <TableRow>
            <TableHead v-if="selectable" scope="col" class="w-12 text-center">
              <Checkbox
                class="mx-auto"
                :aria-label="t('table.content.selectCurrentPage')"
                :disabled="!hasSelectableRows || isLoading"
                :model-value="isAllSelected || (selected.size ? 'indeterminate' : false)"
                @update:model-value="emit('selectAll', $event === true)"
              >
                <Minus v-if="!isAllSelected" aria-hidden="true" />
                <Check v-else aria-hidden="true" />
              </Checkbox>
            </TableHead>
            <TableHead v-if="showIndex" scope="col" class="w-[52px] text-center">{{
              t('table.content.indexColumn')
            }}</TableHead>
            <TableHead
              v-for="column in leaves"
              :key="column.id"
              scope="col"
              :data-column="column.id"
              :style="columnStyle(column)"
              :aria-sort="column.sortField ? sortState(column) : undefined"
            >
              <span class="inline-flex items-center gap-1 align-middle">
                <Button
                  v-if="column.sortField"
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="h-7 gap-1 px-1 text-xs font-medium hover:bg-transparent"
                  :class="[
                    column.align !== 'right' && column.align !== 'center' && '-ml-1',
                    sortState(column) !== 'none'
                      ? 'font-semibold text-accent-foreground hover:text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  ]"
                  :aria-label="
                    t('table.content.sortButtonLabel', {
                      title: column.title,
                      hint: t(sortStates[sortState(column)].hint),
                    })
                  "
                  :title="t(sortStates[sortState(column)].hint)"
                  @click="emit('sort', column)"
                >
                  {{ column.title }}
                  <component
                    :is="sortStates[sortState(column)].icon"
                    class="size-3.5 shrink-0"
                    :class="sortState(column) === 'none' && 'opacity-55'"
                    aria-hidden="true"
                  />
                </Button>
                <span v-else>{{ column.title }}</span>
                <Tooltip v-if="column.tooltip">
                  <TooltipTrigger as-child>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      class="size-5 text-muted-foreground hover:bg-transparent hover:text-foreground"
                      :aria-label="
                        t('table.content.columnTooltipLabel', {
                          title: column.title,
                          tooltip: column.tooltip,
                        })
                      "
                      @click.stop
                    >
                      <CircleHelp class="size-3.5" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent class="max-w-xs">{{ column.tooltip }}</TooltipContent>
                </Tooltip>
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody v-if="isLoading" aria-hidden="true"
          ><TableRow v-for="n in loadingRowCount" :key="n" data-slot="table-skeleton-row"
            ><TableCell v-if="selectable" class="w-12 text-center"
              ><Skeleton class="mx-auto size-4 motion-reduce:animate-none" /></TableCell
            ><TableCell v-if="showIndex" class="w-[52px] text-center"
              ><Skeleton class="mx-auto h-3.5 w-6 motion-reduce:animate-none" /></TableCell
            ><TableCell v-for="column in leaves" :key="column.id" :style="columnStyle(column)"
              ><Skeleton
                class="h-3.5 w-full max-w-40 motion-reduce:animate-none" /></TableCell></TableRow
        ></TableBody>
        <TableBody v-else
          ><TableRow
            v-for="(row, index) in rows"
            :key="rowId(row)"
            :data-row-id="rowId(row)"
            :data-current="isCurrentRow(row) ? 'true' : undefined"
            :data-state="selected.has(String(rowId(row))) ? 'selected' : undefined"
            @click="clickRow(row, $event)"
            @dblclick="clickRow(row, $event, true)"
          >
            <TableCell v-if="selectable" class="w-12 text-center"
              ><Checkbox
                class="mx-auto"
                :aria-label="
                  t('table.content.selectRow', { label: getRowLabel?.(row) ?? rowId(row) })
                "
                :disabled="isRowSelectable?.(row) === false"
                :model-value="selected.has(String(rowId(row)))"
                @update:model-value="emit('select', String(rowId(row)), $event === true)"
            /></TableCell>
            <TableCell
              v-if="showIndex"
              class="w-[52px] text-center text-xs tabular-nums text-muted-foreground"
              >{{ indexOffset + index + 1 }}</TableCell
            >
            <TableCell
              v-for="column in leaves"
              :key="column.id"
              :data-column="column.id"
              :style="columnStyle(column)"
            >
              <div :class="column.copyable ? 'flex min-w-0 items-center gap-1' : 'contents'">
                <slot
                  v-if="$slots[`cell-${column.id}`]"
                  :name="`cell-${column.id}`"
                  :row="row"
                  :value="readCellValue(column, row)"
                />
                <RenderCell
                  v-else-if="column.render"
                  :content="() => column.render!({ row, value: readCellValue(column, row) })"
                />
                <ImageThumbnail
                  v-else-if="column.type === 'image'"
                  :src="cellText(column, row)"
                  :alt="column.imageAlt?.(row) || column.title"
                  :load="column.loadImage"
                />
                <Badge
                  v-else-if="column.type === 'status'"
                  :variant="column.statusVariant?.(row) ?? 'secondary'"
                  >{{ cellText(column, row) || column.emptyText || emptyText || '—' }}</Badge
                >
                <TableCellText
                  v-else
                  :title="column.title"
                  :wrap="column.wrap"
                  :text="cellText(column, row) || column.emptyText || emptyText || '—'"
                  :has-explicit-width="Boolean(column.width)"
                  :max-width="textMaxWidth(column)"
                />
                <Button
                  v-if="column.copyable && cellText(column, row)"
                  type="button"
                  size="icon"
                  variant="ghost"
                  class="size-7 shrink-0"
                  data-slot="cell-copy-trigger"
                  :aria-label="t('table.copyLabel', { name: column.title })"
                  @click.stop="copyCell(cellText(column, row))"
                  ><Copy class="size-3.5" aria-hidden="true"
                /></Button></div></TableCell></TableRow
        ></TableBody>
      </Table></div
  ></TooltipProvider>
</template>

<style scoped>
/* AI modified: the scroll area can fill the page while the visible table ends at its last record. */
.table-scroll :deep(th[aria-sort='ascending']),
.table-scroll :deep(th[aria-sort='descending']) {
  background-color: color-mix(in srgb, var(--accent) 80%, var(--muted));
  color: var(--accent-foreground);
}
.table-scroll[data-density='compact'] :deep(th) {
  height: 30px;
}
.table-scroll[data-density='comfortable'] :deep(th) {
  height: 44px;
}
.table-scroll[data-density='compact'] :deep(td) {
  padding-block: 6px;
}
.table-scroll[data-density='comfortable'] :deep(td) {
  padding-block: 14px;
}
.table-scroll[data-striped='true']
  :deep(
    tbody
      tr[data-row-id]:nth-child(even):not([data-state='selected'], [data-current='true'], :hover)
  ) {
  background-color: color-mix(in srgb, var(--muted) 35%, var(--card));
}
.table-scroll :deep(tr[data-current='true']:not([data-state='selected'])) {
  background-color: color-mix(in srgb, var(--accent) 85%, var(--card));
}
.table-scroll[data-bordered='true'] :deep(tbody td:not(:last-child)) {
  border-inline-end: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
}
</style>
