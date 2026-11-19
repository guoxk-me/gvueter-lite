<script setup lang="ts" generic="T extends object">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  computed,
  nextTick,
  shallowRef,
  useSlots,
  useTemplateRef,
  watch,
  type CSSProperties,
  type VNodeChild,
} from 'vue';

import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Minus } from '@lucide/vue';
import type { DataTableColumn, TableSort } from './types';
import type { TableDisplayRow, TableHeading } from './table-structure';
import TableCellText from './TableCellText.vue';
import { useResizeObserver } from '@vueuse/core';

const props = defineProps<{
  tableId: string;
  scrollResetKey: string;
  leaves: readonly DataTableColumn<T>[];
  headings: readonly TableHeading<T>[][];
  rows: readonly TableDisplayRow<T>[];
  selectedIds: readonly (string | number)[];
  expandedIds: ReadonlySet<string>;
  selectedDescendants: ReadonlyMap<string, number>;
  selectable: boolean;
  isAllSelected: boolean;
  hasSelectableRows: boolean;
  isRowSelectable?: (row: T) => boolean;
  getRowLabel?: (row: T) => string;
  isTree: boolean;
  hasDetails: boolean;
  isLoading: boolean;
  loadingRowCount: number;
  sort: TableSort | null;
  scrollHeight?: number;
  stickyHeader?: boolean;
}>();
const emit = defineEmits<{
  sort: [column: DataTableColumn<T>];
  select: [id: string, checked: boolean];
  selectAll: [checked: boolean];
  expand: [id: string];
}>();
defineSlots<{
  'row-detail'?: (scope: { row: T; collapse: () => void }) => VNodeChild;
  [name: `cell-${string}`]: (scope: { row: T; value: unknown }) => VNodeChild;
}>();
const slots = useSlots();
const scrollViewport = useTemplateRef<HTMLElement>('scrollViewport');
// AI modified: observe the actual table inside the shared component to retain overflow detection.
const tableElement = computed(() => scrollViewport.value?.querySelector('table') ?? null);
// AI modified: closing one detail preserves its siblings and returns keyboard users to the owning row.
async function collapseDetail(id: string) {
  if (!props.expandedIds.has(id)) return;
  emit('expand', id);
  await nextTick();
  scrollViewport.value
    ?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"] [data-slot="detail-toggle"]`)
    ?.focus();
}
const hasHorizontalOverflow = shallowRef(false);
// AI modified: advertise scrolling only when columns actually extend beyond the visible area.
function checkOverflow() {
  const viewport = scrollViewport.value;
  hasHorizontalOverflow.value = Boolean(
    viewport && viewport.scrollWidth > viewport.clientWidth + 1,
  );
}
useResizeObserver([scrollViewport, tableElement], checkOverflow);
// AI modified: new query pages start at the first row while retaining the chosen horizontal columns.
watch(
  () => props.scrollResetKey,
  () => {
    if (scrollViewport.value) scrollViewport.value.scrollTop = 0;
  },
);
const RenderCell = (props: { content: () => VNodeChild }) => props.content();
const selected = computed(() => new Set(props.selectedIds.map(String)));
// AI modified: keyboard scrolling must reserve pinned columns, including reverse Tab on narrow screens.
const pinnedWidths = computed(() =>
  props.leaves.reduce(
    (widths, column) => {
      if (column.fixed === 'left') {
        widths.left += column.width ?? 0;
        if (column.fixedOnMobile) widths.mobileLeft += column.width ?? 0;
      } else if (column.fixed === 'right') widths.right += column.width ?? 0;
      return widths;
    },
    { left: 0, mobileLeft: 0, right: 0 },
  ),
);
// AI modified: native focus scrolling can leave partly visible controls behind sticky columns.
function revealFocusedControl(event: FocusEvent) {
  const viewport = scrollViewport.value;
  const control = event.target;
  if (!viewport || !(control instanceof HTMLElement) || control === viewport) return;
  const cell = control.closest('th, td');
  if (cell && getComputedStyle(cell).position === 'sticky') return;
  const bounds = viewport.getBoundingClientRect();
  const controlBounds = control.getBoundingClientRect();
  const style = getComputedStyle(viewport);
  const start = bounds.left + Number.parseFloat(style.scrollPaddingInlineStart);
  const end = bounds.right - Number.parseFloat(style.scrollPaddingInlineEnd);
  if (controlBounds.left < start) viewport.scrollLeft += controlBounds.left - start;
  else if (controlBounds.right > end) viewport.scrollLeft += controlBounds.right - end;
}
const tableWidth = computed(() =>
  props.leaves.every((column) => column.width)
    ? props.leaves.reduce(
        (sum, column) => sum + column.width!,
        (props.selectable ? 48 : 0) + (props.hasDetails ? 68 : 0),
      )
    : undefined,
);
function cellValue(column: DataTableColumn<T>, row: T): unknown {
  return column.read ? column.read(row) : column.field ? row[column.field] : undefined;
}
function label(row: TableDisplayRow<T>) {
  return props.getRowLabel?.(row.record) ?? row.id;
}
// AI modified: expose the next sorting action while aria-sort describes the current state.
function nextSortLabel(column: DataTableColumn<T>) {
  return props.sort?.field !== column.sortField
    ? '点击升序'
    : props.sort?.direction === 'asc'
      ? '点击降序'
      : '取消排序';
}
function columnStyle(column: DataTableColumn<T>): CSSProperties {
  const index = props.leaves.findIndex((entry) => entry.id === column.id);
  const offset =
    column.fixed === 'left'
      ? props.leaves
          .slice(0, index)
          .filter((entry) => entry.fixed === 'left')
          .reduce((sum, entry) => sum + (entry.width ?? 0), 0)
      : props.leaves
          .slice(index + 1)
          .filter((entry) => entry.fixed === 'right')
          .reduce((sum, entry) => sum + (entry.width ?? 0), 0);
  return {
    textAlign: column.align,
    width: column.width ? `${column.width}px` : undefined,
    ...(column.fixed ? { [column.fixed]: `${offset}px` } : {}),
  };
}
</script>

<template>
  <p
    v-if="hasHorizontalOverflow"
    data-slot="table-scroll-hint"
    class="border-b border-border px-3 py-1 text-right text-xs leading-5 text-muted-foreground"
  >
    左右滚动查看更多列
  </p>
  <!-- AI modified: headers and pinned cells share one scroll container, preserving alignment in both axes. -->
  <div
    ref="scrollViewport"
    data-slot="table-container"
    class="table-scroll relative w-full overflow-auto"
    :class="[isTree && 'tree-table', headings.length > 1 && 'grouped-table']"
    :style="{
      maxHeight: scrollHeight ? `${scrollHeight}px` : undefined,
      '--table-fixed-start': `${pinnedWidths.left}px`,
      '--table-mobile-fixed-start': `${pinnedWidths.mobileLeft}px`,
      '--table-fixed-end': `${pinnedWidths.right}px`,
    }"
    :tabindex="scrollHeight || hasHorizontalOverflow ? 0 : undefined"
    :role="scrollHeight || hasHorizontalOverflow ? 'region' : undefined"
    :aria-label="scrollHeight || hasHorizontalOverflow ? `${tableId}滚动区域` : undefined"
    @focusin="revealFocusedControl"
  >
    <Table
      :scrollable="false"
      :style="
        tableWidth
          ? { width: `${tableWidth}px`, minWidth: '100%', tableLayout: 'fixed' }
          : undefined
      "
      :aria-label="tableId"
    >
      <colgroup v-if="tableWidth">
        <col v-if="selectable" style="width: 48px" />
        <col v-if="hasDetails" style="width: 68px" />
        <col v-for="column in leaves" :key="column.id" :style="{ width: `${column.width}px` }" />
      </colgroup>
      <TableHeader :class="stickyHeader && 'sticky top-0 z-20 bg-muted'">
        <TableRow v-for="(level, depth) in headings" :key="depth">
          <TableHead v-if="depth === 0 && selectable" :rowspan="headings.length" scope="col">
            <Checkbox
              :aria-label="isTree ? '选择全部节点' : '选择当前页'"
              class="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground"
              :model-value="isAllSelected ? true : selectedIds.length ? 'indeterminate' : false"
              :disabled="!hasSelectableRows || isLoading"
              @update:model-value="emit('selectAll', $event === true)"
            >
              <template v-if="selectedIds.length && !isAllSelected" #default
                ><Minus class="size-3.5" aria-hidden="true"
              /></template>
            </Checkbox>
          </TableHead>
          <TableHead v-if="depth === 0 && hasDetails" :rowspan="headings.length" scope="col"
            ><span class="sr-only">展开明细</span></TableHead
          >
          <TableHead
            v-for="heading in level"
            :key="heading.column.id"
            :colspan="heading.colSpan"
            :rowspan="heading.rowSpan"
            :scope="heading.isGroup ? 'colgroup' : 'col'"
            :data-column="heading.column.id"
            :data-fixed="heading.column.fixed"
            :data-mobile-fixed="heading.column.fixedOnMobile"
            :style="columnStyle(heading.column)"
            :class="[
              heading.isGroup && 'border-b border-border text-center',
              heading.column.fixed && 'pinned-cell bg-muted',
              heading.column.sortField &&
                sort?.field === heading.column.sortField &&
                'bg-primary/5',
            ]"
            :aria-sort="
              !heading.isGroup && heading.column.sortField
                ? sort?.field === heading.column.sortField
                  ? sort.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none'
                : undefined
            "
          >
            <Button
              v-if="!heading.isGroup && heading.column.sortField"
              variant="ghost"
              class="gap-1 px-1 text-[13px]"
              :aria-label="`${heading.column.title}，${nextSortLabel(heading.column)}`"
              :title="nextSortLabel(heading.column)"
              :class="sort?.field === heading.column.sortField && 'text-primary'"
              @click="emit('sort', heading.column)"
              >{{ heading.column.title }}
              <component
                :is="
                  sort?.field === heading.column.sortField
                    ? sort.direction === 'asc'
                      ? ArrowUp
                      : ArrowDown
                    : ArrowUpDown
                "
                class="size-3.5 shrink-0"
                aria-hidden="true"
                data-slot="sort-indicator"
              />
            </Button>
            <span v-else>{{ heading.column.title }}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody v-if="isLoading" aria-hidden="true">
        <TableRow
          v-for="rowIndex in loadingRowCount"
          :key="rowIndex"
          data-slot="table-skeleton-row"
          style="height: var(--table-row-height, 44px)"
        >
          <TableCell v-if="selectable"
            ><Skeleton class="size-4 motion-reduce:animate-none"
          /></TableCell>
          <TableCell v-if="hasDetails"
            ><Skeleton class="size-4 motion-reduce:animate-none"
          /></TableCell>
          <TableCell v-for="column in leaves" :key="column.id"
            ><Skeleton class="h-4 w-3/4 motion-reduce:animate-none"
          /></TableCell>
        </TableRow>
      </TableBody>
      <TableBody v-else>
        <template v-for="row in rows" :key="row.id">
          <TableRow
            :data-row-id="row.id"
            :data-depth="row.depth"
            :data-state="selected.has(row.id) ? 'selected' : undefined"
          >
            <TableCell v-if="selectable"
              ><Checkbox
                :aria-label="`选择 ${label(row)}`"
                :model-value="selected.has(row.id)"
                :disabled="!(isRowSelectable?.(row.record) ?? true)"
                @update:model-value="emit('select', row.id, $event === true)"
            /></TableCell>
            <TableCell v-if="hasDetails"
              ><Button
                data-slot="detail-toggle"
                variant="ghost"
                size="icon"
                class="size-11 md:size-8"
                :aria-label="`${expandedIds.has(row.id) ? '收起' : '展开'} ${label(row)} 明细`"
                :aria-expanded="expandedIds.has(row.id)"
                @click="emit('expand', row.id)"
                ><ChevronRight
                  class="size-4 transition-transform motion-reduce:transition-none"
                  :class="expandedIds.has(row.id) && 'rotate-90'"
                  aria-hidden="true" /></Button
            ></TableCell>
            <TableCell
              v-for="(column, index) in leaves"
              :key="column.id"
              :data-column="column.id"
              :data-fixed="column.fixed"
              :data-mobile-fixed="column.fixedOnMobile"
              :style="columnStyle(column)"
              :class="column.fixed && 'pinned-cell bg-card'"
            >
              <div
                :class="isTree && index === 0 && 'flex items-center gap-1'"
                :style="isTree && index === 0 ? { paddingLeft: `${row.depth * 20}px` } : undefined"
              >
                <template v-if="isTree && index === 0">
                  <Button
                    v-if="row.hasChildren"
                    variant="ghost"
                    size="icon"
                    class="size-11 shrink-0 md:size-8"
                    :aria-label="`${expandedIds.has(row.id) ? '收起' : '展开'} ${label(row)}`"
                    :aria-expanded="expandedIds.has(row.id)"
                    @click="emit('expand', row.id)"
                    ><ChevronRight
                      class="size-4 transition-transform motion-reduce:transition-none"
                      :class="expandedIds.has(row.id) && 'rotate-90'"
                      aria-hidden="true"
                  /></Button>
                  <span v-else class="w-11 shrink-0 md:w-8" aria-hidden="true" />
                  <span class="sr-only">第 {{ row.depth + 1 }} 层：</span>
                </template>
                <slot
                  v-if="slots[`cell-${column.id}`]"
                  :name="`cell-${column.id}`"
                  :row="row.record"
                  :value="cellValue(column, row.record)"
                />
                <RenderCell
                  v-else-if="column.render"
                  :content="
                    () => column.render!({ row: row.record, value: cellValue(column, row.record) })
                  "
                />
                <TableCellText
                  v-else
                  :text="String(cellValue(column, row.record) ?? '')"
                  :wrap="column.wrap"
                  :title="column.title"
                />
                <!-- AI modified: identify hidden selections without implying parent/child checkbox linkage. -->
                <span
                  v-if="
                    isTree &&
                    index === 0 &&
                    !expandedIds.has(row.id) &&
                    selectedDescendants.get(row.id)
                  "
                  data-slot="hidden-selection"
                  class="shrink-0 rounded bg-primary/10 px-1.5 py-1 text-xs text-primary"
                >
                  含 {{ selectedDescendants.get(row.id) }} 个已选
                </span>
              </div>
            </TableCell>
          </TableRow>
          <TableRow
            v-if="hasDetails && expandedIds.has(row.id)"
            data-slot="table-detail-row"
            class="bg-muted/30 hover:bg-muted/30"
          >
            <TableCell :colspan="leaves.length + (selectable ? 1 : 0) + 1" class="p-0!">
              <div class="detail-content p-4" role="region" :aria-label="`${label(row)}明细`">
                <slot
                  name="row-detail"
                  :row="row.record"
                  :collapse="() => collapseDetail(row.id)"
                />
              </div>
            </TableCell>
          </TableRow>
        </template>
      </TableBody>
    </Table>
  </div>
</template>

<style scoped>
.table-scroll {
  container-type: inline-size;
  scroll-padding-inline-start: var(--table-fixed-start);
  scroll-padding-inline-end: var(--table-fixed-end);
}
/* AI modified: leaf rows reserve button, padding and border height to match expandable ancestors. */
.tree-table :deep(tbody tr) {
  height: 61px;
}
@media (min-width: 768px) {
  .tree-table :deep(tbody tr) {
    height: 49px;
  }
}
.pinned-cell {
  position: sticky;
  z-index: 10;
}
.pinned-cell[data-fixed='left'] {
  box-shadow: 1px 0 var(--border);
}
.pinned-cell[data-fixed='right'] {
  box-shadow: -1px 0 var(--border);
}
[data-state='selected'] > .pinned-cell {
  background: var(--muted);
}
/* AI modified: group boundaries stay legible across mixed-depth headers and horizontal scrolling. */
.grouped-table :deep(th) {
  border-inline-end: 1px solid var(--border);
}
.grouped-table :deep(th[scope='colgroup']) {
  background: var(--muted);
}
.detail-content {
  position: sticky;
  left: 0;
  width: 100%;
  max-width: 100cqw;
  white-space: normal;
}
/* AI modified: keep a readable center on phones while the action column stays reachable. */
@media (max-width: 639px) {
  .table-scroll {
    scroll-padding-inline-start: var(--table-mobile-fixed-start);
  }
  .pinned-cell[data-fixed='left']:not([data-mobile-fixed='true']) {
    position: static;
    box-shadow: none;
  }
}
</style>
