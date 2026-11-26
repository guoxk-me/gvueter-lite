<script setup lang="ts" generic="T extends object">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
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
  TableFooter,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

import {
  ArrowDown,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  GripVertical,
  Lock,
  Minus,
} from '@lucide/vue';
import { useAppI18n } from '@/locales';
import type { DataTableColumn, TableDensity, TableSort } from './types';
import type { TableDisplayRow, TableHeading } from './table-structure';
import type { ColumnSetting } from './use-column-layout';
import TableCellText from './TableCellText.vue';
import { useResizeObserver } from '@vueuse/core';

const { t } = useAppI18n();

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
  hasCustomWidths?: boolean;
  hasPinnedColumns?: boolean;
  canCustomizeColumns?: boolean;
  columnSettingsMap?: ReadonlyMap<string, ColumnSetting>;
  density?: TableDensity;
  emptyText?: string;
  rawRecords?: readonly T[];
  rowDraggable?: boolean;
  showIndex?: boolean;
  indexOffset?: number;
  striped?: boolean;
  bordered?: boolean;
  highlightCurrentRow?: boolean;
  currentRowId?: string | number | null;
  scrollHeight?: number;
  stickyHeader?: boolean;
}>();
const emit = defineEmits<{
  sort: [column: DataTableColumn<T>];
  select: [id: string, checked: boolean];
  selectAll: [checked: boolean];
  expand: [id: string];
  moveColumn: [id: string, target: string];
  resizeColumn: [id: string, width?: number, persist?: boolean];
  pinColumn: [id: string, fixed?: 'left' | 'right' | 'none'];
  moveRow: [fromId: string, toId: string];
  rowClick: [row: T, event: MouseEvent];
  rowDblclick: [row: T, event: MouseEvent];
}>();
defineSlots<{
  'row-detail'?: (scope: { row: T; collapse: () => void }) => VNodeChild;
  'row-context-menu'?: (scope: { row: T }) => VNodeChild;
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
const hasVerticalOverflow = shallowRef(false);
const isScrolledLeft = shallowRef(false);
const isScrolledRight = shallowRef(false);
const viewportWidth = shallowRef(0);
const stickyHeaderHeight = shallowRef(0);
const canScroll = computed(
  () => Boolean(props.scrollHeight) || hasHorizontalOverflow.value || hasVerticalOverflow.value,
);
function updateScrollEdges() {
  const viewport = scrollViewport.value;
  if (!viewport) return;
  isScrolledLeft.value = viewport.scrollLeft > 1;
  isScrolledRight.value = viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1;
}
function checkOverflow() {
  const viewport = scrollViewport.value;
  viewportWidth.value = viewport ? Math.floor(viewport.clientWidth) : 0;
  const thead = tableElement.value?.querySelector('thead');
  stickyHeaderHeight.value =
    props.stickyHeader && thead ? Math.ceil(thead.getBoundingClientRect().height) : 0;
  hasVerticalOverflow.value = Boolean(
    viewport && viewport.scrollHeight > viewport.clientHeight + 1,
  );
  hasHorizontalOverflow.value = Boolean(
    viewport && viewport.scrollWidth > viewport.clientWidth + 1,
  );
  updateScrollEdges();
}
// AI modified: showing the overflow hint resizes a fitted viewport. Measure outside the observer delivery cycle.
let overflowFrame = 0;
useResizeObserver([scrollViewport, tableElement], () => {
  cancelAnimationFrame(overflowFrame);
  overflowFrame = requestAnimationFrame(checkOverflow);
});
onMounted(() => {
  checkOverflow();
});
watch(
  () => [props.leaves, props.rows.length, props.isLoading],
  () => {
    void nextTick(checkOverflow);
  },
);

// --- Header Column Drag Reordering ---
const draggingColumnId = shallowRef('');
const dropTargetColumnId = shallowRef('');
const dropColumnSide = shallowRef<'before' | 'after'>('before');

function canDragColumn(heading: TableHeading<T>) {
  if (!props.canCustomizeColumns || heading.isGroup || resizingColumnId.value) return false;
  return (props.columnSettingsMap?.get(heading.column.id)?.peers.length ?? 0) > 1;
}
function isColumnPeer(sourceId: string, targetId: string) {
  if (!sourceId || !targetId || sourceId === targetId) return false;
  return Boolean(props.columnSettingsMap?.get(sourceId)?.peers.includes(targetId));
}
function columnLockReason(heading: TableHeading<T>) {
  if (!props.canCustomizeColumns || heading.isGroup) return undefined;
  return props.columnSettingsMap?.get(heading.column.id)?.lockReason;
}
function onColumnDragStart(heading: TableHeading<T>, event: DragEvent) {
  if (!canDragColumn(heading)) {
    event.preventDefault();
    return;
  }
  draggingColumnId.value = heading.column.id;
  dropTargetColumnId.value = '';
  event.dataTransfer?.setData('text/plain', heading.column.id);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}
function onColumnDragOver(heading: TableHeading<T>, event: DragEvent) {
  if (!isColumnPeer(draggingColumnId.value, heading.column.id)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const cell = event.currentTarget;
  if (cell instanceof HTMLElement) {
    const rect = cell.getBoundingClientRect();
    dropColumnSide.value = event.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
  }
  dropTargetColumnId.value = heading.column.id;
}
function onColumnDragLeave(heading: TableHeading<T>) {
  if (dropTargetColumnId.value === heading.column.id) dropTargetColumnId.value = '';
}
function onColumnDrop(heading: TableHeading<T>, event: DragEvent) {
  if (!isColumnPeer(draggingColumnId.value, heading.column.id)) return;
  event.preventDefault();
  const sourceId = draggingColumnId.value;
  clearColumnDrag();
  emit('moveColumn', sourceId, heading.column.id);
}
function clearColumnDrag() {
  draggingColumnId.value = '';
  dropTargetColumnId.value = '';
}

// --- Header Column Edge Resizing ---
const resizingColumnId = shallowRef('');
const resizingWidth = shallowRef(0);
const resizeGuideX = shallowRef<number | null>(null);
let stopResizeListeners: (() => void) | null = null;

function cleanupResize() {
  stopResizeListeners?.();
  stopResizeListeners = null;
  resizingColumnId.value = '';
  resizingWidth.value = 0;
  resizeGuideX.value = null;
}
function startColumnResize(column: DataTableColumn<T>, event: PointerEvent) {
  if (!props.canCustomizeColumns) return;
  cleanupResize();
  const handle = event.currentTarget as HTMLElement | null;
  const cell = handle?.closest('th');
  const viewport = scrollViewport.value;
  const startWidth = column.width ?? cell?.getBoundingClientRect().width ?? 160;
  const startX = event.clientX;
  const invert = column.fixed === 'right' ? -1 : 1;
  const settingMin = props.columnSettingsMap?.get(column.id)?.minWidth ?? 72;
  let measuredMin = settingMin;
  if (cell) {
    const headerContent = cell.querySelector<HTMLElement>('[data-slot="column-header-content"]');
    if (headerContent) {
      const style = getComputedStyle(cell);
      const padX =
        (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
      const contentWidth = headerContent.scrollWidth || headerContent.getBoundingClientRect().width;
      if (contentWidth > 0) measuredMin = Math.ceil(contentWidth + padX + 2);
    }
  }
  const minWidth = Math.min(640, Math.max(settingMin, measuredMin));
  resizingColumnId.value = column.id;
  resizingWidth.value = Math.round(startWidth);
  if (viewport) {
    const vpRect = viewport.getBoundingClientRect();
    resizeGuideX.value = event.clientX - vpRect.left + viewport.scrollLeft;
  }

  let finalWidth = Math.round(startWidth);
  let moved = false;
  const onMove = (moveEvent: PointerEvent) => {
    const delta = (moveEvent.clientX - startX) * invert;
    const nextWidth = Math.max(minWidth, Math.min(640, Math.round(startWidth + delta)));
    finalWidth = nextWidth;
    moved = true;
    resizingWidth.value = nextWidth;
    if (viewport) {
      const vpRect = viewport.getBoundingClientRect();
      resizeGuideX.value = moveEvent.clientX - vpRect.left + viewport.scrollLeft;
    }
    emit('resizeColumn', column.id, nextWidth, false);
  };
  const onUp = () => {
    if (moved) emit('resizeColumn', column.id, finalWidth, true);
    cleanupResize();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp, { once: true });
  window.addEventListener('pointercancel', onUp, { once: true });
  stopResizeListeners = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  };
}

// --- Header Quick Pin ---
function canPinLeft(heading: TableHeading<T>) {
  if (!props.canCustomizeColumns || heading.isGroup) return false;
  return Boolean(props.columnSettingsMap?.get(heading.column.id)?.canPinLeft);
}
function canPinRight(heading: TableHeading<T>) {
  if (!props.canCustomizeColumns || heading.isGroup) return false;
  return Boolean(props.columnSettingsMap?.get(heading.column.id)?.canPinRight);
}
function canPinColumn(heading: TableHeading<T>) {
  return canPinLeft(heading) || canPinRight(heading);
}
function toggleColumnPin(column: DataTableColumn<T>, side: 'left' | 'right') {
  emit('pinColumn', column.id, column.fixed === side ? 'none' : side);
}

// --- Body Row Drag Reordering ---
const draggingRowId = shallowRef('');
const dropTargetRowId = shallowRef('');
const dropRowSide = shallowRef<'before' | 'after'>('before');
const contextMenuRow = shallowRef<T | null>(null);

function onRowDragStart(id: string, event: DragEvent) {
  if (!props.rowDraggable || props.isTree) {
    event.preventDefault();
    return;
  }
  draggingRowId.value = id;
  dropTargetRowId.value = '';
  event.dataTransfer?.setData('text/plain', id);
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    const rowEl =
      event.currentTarget instanceof HTMLElement ? event.currentTarget.closest('tr') : null;
    if (rowEl && typeof event.dataTransfer.setDragImage === 'function') {
      event.dataTransfer.setDragImage(rowEl, 20, 20);
    }
  }
}
function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'a, button, input, select, textarea, label, [role="button"], [role="checkbox"], [role="switch"], [data-slot="row-drag-handle"]',
    ),
  );
}
function onRowClick(row: TableDisplayRow<T>, event: MouseEvent) {
  if (isInteractiveTarget(event.target)) return;
  emit('rowClick', row.record, event);
}
function onRowDblclick(row: TableDisplayRow<T>, event: MouseEvent) {
  if (isInteractiveTarget(event.target)) return;
  emit('rowDblclick', row.record, event);
}
function onRowDragOver(id: string, event: DragEvent) {
  if (!draggingRowId.value || draggingRowId.value === id) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const rowEl = event.currentTarget;
  if (rowEl instanceof HTMLElement) {
    const rect = rowEl.getBoundingClientRect();
    dropRowSide.value = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
  }
  dropTargetRowId.value = id;
}
function onRowDragLeave(id: string) {
  if (dropTargetRowId.value === id) dropTargetRowId.value = '';
}
function onRowDrop(id: string, event: DragEvent) {
  if (!draggingRowId.value || draggingRowId.value === id) return;
  event.preventDefault();
  const fromId = draggingRowId.value;
  clearRowDrag();
  emit('moveRow', fromId, id);
}
function clearRowDrag() {
  draggingRowId.value = '';
  dropTargetRowId.value = '';
}

// --- Copyable Cell ---
const copiedCellKey = shallowRef('');
let copiedTimer: ReturnType<typeof setTimeout> | null = null;
async function copyCellValue(rowId: string, columnId: string, text: string) {
  if (!text) return;
  try {
    await navigator.clipboard?.writeText(text);
  } catch {
    /* Clipboard API may be unavailable in restricted contexts. */
  }
  copiedCellKey.value = `${rowId}:${columnId}`;
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedCellKey.value = '';
  }, 1500);
}

onBeforeUnmount(() => {
  cancelAnimationFrame(overflowFrame);
  cleanupResize();
  if (copiedTimer) clearTimeout(copiedTimer);
});
// AI modified: new query pages start at the first row while retaining the chosen horizontal columns.
watch(
  () => props.scrollResetKey,
  () => {
    if (scrollViewport.value) scrollViewport.value.scrollTop = 0;
  },
);
const RenderCell = (props: { content: () => VNodeChild }) => props.content();
const selected = computed(() => new Set(props.selectedIds.map(String)));
const hasLeftFixed = computed(() => props.leaves.some((column) => column.fixed === 'left'));
const hasMobileLeftFixed = computed(() =>
  props.leaves.some((column) => column.fixed === 'left' && column.fixedOnMobile),
);
const lastLeftFixedId = computed(() => {
  let last = '';
  for (const column of props.leaves) {
    if (column.fixed === 'left') last = column.id;
  }
  return last;
});
const firstRightFixedId = computed(
  () => props.leaves.find((column) => column.fixed === 'right')?.id ?? '',
);
function fixedEdge(column: DataTableColumn<T>): 'left' | 'right' | undefined {
  if (column.fixed === 'left' && column.id === lastLeftFixedId.value) return 'left';
  if (column.fixed === 'right' && column.id === firstRightFixedId.value) return 'right';
  return undefined;
}
const leadingWidths = computed(() => {
  const select = props.selectable ? 48 : 0;
  const detail = props.hasDetails ? 68 : 0;
  const index = props.showIndex ? 52 : 0;
  return {
    selectLeft: 0,
    detailLeft: select,
    indexLeft: select + detail,
    total: select + detail + index,
  };
});
const leadingPinnedWidth = computed(() => (hasLeftFixed.value ? leadingWidths.value.total : 0));
function leadingCellStyle(offset: number, width: number): CSSProperties {
  return {
    width: `${width}px`,
    ...(hasLeftFixed.value ? { left: `${offset}px`, '--table-mobile-left': `${offset}px` } : {}),
  };
}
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
    {
      left: leadingPinnedWidth.value,
      mobileLeft: hasMobileLeftFixed.value ? leadingWidths.value.total : 0,
      right: 0,
    },
  ),
);
// AI modified: native focus scrolling can leave partly visible controls behind sticky columns or sticky headers.
function revealFocusedControl(event: FocusEvent) {
  const viewport = scrollViewport.value;
  const control = event.target;
  if (!viewport || !(control instanceof HTMLElement) || control === viewport) return;
  const bounds = viewport.getBoundingClientRect();
  const controlBounds = control.getBoundingClientRect();
  if (props.stickyHeader && !control.closest('thead')) {
    const thead = tableElement.value?.querySelector('thead');
    const headerBottom = thead ? thead.getBoundingClientRect().bottom : bounds.top;
    if (controlBounds.top < headerBottom) {
      viewport.scrollTop -= headerBottom - controlBounds.top + 4;
    }
  }
  const cell = control.closest('th, td');
  if (cell && getComputedStyle(cell).position === 'sticky') return;
  const style = getComputedStyle(viewport);
  const start = bounds.left + Number.parseFloat(style.scrollPaddingInlineStart);
  const end = bounds.right - Number.parseFloat(style.scrollPaddingInlineEnd);
  if (controlBounds.left < start) viewport.scrollLeft += controlBounds.left - start;
  else if (controlBounds.right > end) viewport.scrollLeft += controlBounds.right - end;
}
const rawTableWidth = computed(() =>
  props.hasCustomWidths || props.hasPinnedColumns || props.leaves.every((column) => column.width)
    ? props.leaves.reduce((sum, column) => sum + (column.width ?? 160), leadingWidths.value.total)
    : undefined,
);
// AI modified: distribute surplus viewport width only to unpinned columns so sticky columns never stretch past their offsets.
const effectiveColumnWidths = computed(() => {
  const map = new Map<string, number>();
  if (rawTableWidth.value === undefined) return map;
  const unpinned = props.leaves.filter((column) => !column.fixed);
  const surplus =
    props.hasPinnedColumns &&
    !props.hasCustomWidths &&
    unpinned.length > 0 &&
    viewportWidth.value > rawTableWidth.value
      ? viewportWidth.value - rawTableWidth.value
      : 0;
  const share = surplus > 0 ? Math.floor(surplus / unpinned.length) : 0;
  const remainder = surplus > 0 ? surplus - share * unpinned.length : 0;
  const lastUnpinnedId = unpinned.at(-1)?.id;
  for (const column of props.leaves) {
    const base = column.width ?? 160;
    const extra = !column.fixed ? share + (column.id === lastUnpinnedId ? remainder : 0) : 0;
    map.set(column.id, base + extra);
  }
  return map;
});
const tableWidth = computed(() => {
  if (rawTableWidth.value === undefined) return undefined;
  let total = leadingWidths.value.total;
  for (const column of props.leaves) {
    total += effectiveColumnWidths.value.get(column.id) ?? column.width ?? 160;
  }
  return total;
});
function cellValue(column: DataTableColumn<T>, row: T): unknown {
  return column.read ? column.read(row) : column.field ? row[column.field] : undefined;
}
function rawCellText(column: DataTableColumn<T>, row: T): string {
  const value = cellValue(column, row);
  if (value === null || value === undefined || value === '') return '';
  return String(value);
}
function formattedCellText(column: DataTableColumn<T>, row: T): string {
  const text = rawCellText(column, row);
  return text || (column.emptyText ?? props.emptyText ?? '');
}
const hasSummary = computed(() => props.leaves.some((column) => column.summary !== undefined));
const summaryRecords = computed(() => props.rawRecords ?? props.rows.map((row) => row.record));
function summaryCellText(column: DataTableColumn<T>, index: number): string {
  if (column.summary !== undefined) {
    const result =
      typeof column.summary === 'function' ? column.summary(summaryRecords.value) : column.summary;
    return result === null || result === undefined ? '' : String(result);
  }
  return index === 0 ? t('table.content.summary') : '';
}
function label(row: TableDisplayRow<T>) {
  return props.getRowLabel?.(row.record) ?? row.id;
}
// AI modified: expose the next sorting action while aria-sort describes the current state.
function nextSortLabel(column: DataTableColumn<T>) {
  return props.sort?.field !== column.sortField
    ? t('table.content.sortAscHint')
    : props.sort?.direction === 'asc'
      ? t('table.content.sortDescHint')
      : t('table.content.sortClearHint');
}
function columnStyle(column: DataTableColumn<T>): CSSProperties {
  const index = props.leaves.findIndex((entry) => entry.id === column.id);
  const effectiveWidth = effectiveColumnWidths.value.get(column.id) ?? column.width;
  const offset =
    column.fixed === 'left'
      ? leadingPinnedWidth.value +
        props.leaves
          .slice(0, index)
          .filter((entry) => entry.fixed === 'left')
          .reduce((sum, entry) => sum + (entry.width ?? 0), 0)
      : props.leaves
          .slice(index + 1)
          .filter((entry) => entry.fixed === 'right')
          .reduce((sum, entry) => sum + (entry.width ?? 0), 0);
  const mobileLeftOffset =
    column.fixed === 'left' && column.fixedOnMobile
      ? (hasMobileLeftFixed.value ? leadingWidths.value.total : 0) +
        props.leaves
          .slice(0, index)
          .filter((entry) => entry.fixed === 'left' && entry.fixedOnMobile)
          .reduce((sum, entry) => sum + (entry.width ?? 0), 0)
      : undefined;
  return {
    textAlign: column.align,
    width: effectiveWidth ? `${effectiveWidth}px` : undefined,
    ...(column.fixed ? { [column.fixed]: `${offset}px` } : {}),
    ...(mobileLeftOffset !== undefined ? { '--table-mobile-left': `${mobileLeftOffset}px` } : {}),
  };
}
</script>

<template>
  <p
    v-if="hasHorizontalOverflow"
    data-slot="table-scroll-hint"
    class="px-2 pb-1 text-right text-[11px] leading-4 text-muted-foreground/80"
  >
    {{ t('table.content.scrollHint') }}
  </p>
  <!-- AI modified: headers and pinned cells share one scroll container, preserving alignment in both axes. -->
  <div
    ref="scrollViewport"
    data-slot="table-container"
    :data-density="density ?? 'default'"
    :data-striped="striped || undefined"
    :data-bordered="bordered || undefined"
    :data-scrolled-left="isScrolledLeft || undefined"
    :data-scrolled-right="isScrolledRight || undefined"
    class="table-scroll relative w-full overflow-auto"
    :class="[isTree && 'tree-table', headings.length > 1 && 'grouped-table']"
    :style="{
      maxHeight: scrollHeight ? `${scrollHeight}px` : undefined,
      scrollPaddingTop: stickyHeaderHeight ? `${stickyHeaderHeight}px` : undefined,
      '--table-fixed-start': `${pinnedWidths.left}px`,
      '--table-mobile-fixed-start': `${pinnedWidths.mobileLeft}px`,
      '--table-fixed-end': `${pinnedWidths.right}px`,
    }"
    :tabindex="canScroll ? 0 : undefined"
    :role="canScroll ? 'region' : undefined"
    :aria-label="canScroll ? t('table.scrollRegionLabel', { tableId }) : undefined"
    @scroll.passive="updateScrollEdges"
    @focusin="revealFocusedControl"
  >
    <div
      v-if="resizingColumnId && resizeGuideX !== null"
      data-slot="column-resize-guide"
      aria-hidden="true"
      class="column-resize-guide"
      :style="{ left: `${resizeGuideX}px` }"
    >
      <span class="column-resize-badge">{{ resizingWidth }}px</span>
    </div>
    <TooltipProvider :delay-duration="200">
      <Table
        :scrollable="false"
        :style="
          tableWidth
            ? {
                width: `${tableWidth}px`,
                minWidth: hasCustomWidths || hasPinnedColumns ? '0' : '100%',
                tableLayout: 'fixed',
              }
            : undefined
        "
        :aria-label="tableId"
      >
        <colgroup v-if="tableWidth">
          <col v-if="selectable" style="width: 48px" />
          <col v-if="hasDetails" style="width: 68px" />
          <col v-if="showIndex" style="width: 52px" />
          <col
            v-for="column in leaves"
            :key="column.id"
            :style="{ width: `${effectiveColumnWidths.get(column.id) ?? column.width ?? 160}px` }"
          />
        </colgroup>
        <TableHeader :class="stickyHeader && 'sticky top-0 z-25 bg-muted'">
          <TableRow v-for="(level, depth) in headings" :key="depth">
            <TableHead
              v-if="depth === 0 && selectable"
              :rowspan="headings.length"
              scope="col"
              data-system-column="select"
              :data-fixed="hasLeftFixed ? 'left' : undefined"
              :data-mobile-fixed="hasMobileLeftFixed || undefined"
              :style="leadingCellStyle(leadingWidths.selectLeft, 48)"
              :class="['w-12 text-center', hasLeftFixed && 'pinned-cell bg-muted']"
            >
              <Checkbox
                :aria-label="
                  isTree ? t('table.content.selectAllNodes') : t('table.content.selectCurrentPage')
                "
                class="mx-auto data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground"
                :model-value="isAllSelected ? true : selectedIds.length ? 'indeterminate' : false"
                :disabled="!hasSelectableRows || isLoading"
                @update:model-value="emit('selectAll', $event === true)"
              >
                <template v-if="selectedIds.length && !isAllSelected" #default
                  ><Minus class="size-3.5" aria-hidden="true"
                /></template>
              </Checkbox>
            </TableHead>
            <TableHead
              v-if="depth === 0 && hasDetails"
              :rowspan="headings.length"
              scope="col"
              data-system-column="detail"
              :data-fixed="hasLeftFixed ? 'left' : undefined"
              :data-mobile-fixed="hasMobileLeftFixed || undefined"
              :style="leadingCellStyle(leadingWidths.detailLeft, 68)"
              :class="[hasLeftFixed && 'pinned-cell bg-muted']"
              ><span class="sr-only">{{ t('table.content.expandDetails') }}</span></TableHead
            >
            <TableHead
              v-if="depth === 0 && showIndex"
              :rowspan="headings.length"
              scope="col"
              data-system-column="index"
              :data-fixed="hasLeftFixed ? 'left' : undefined"
              :data-mobile-fixed="hasMobileLeftFixed || undefined"
              :style="leadingCellStyle(leadingWidths.indexLeft, 52)"
              :class="['w-[52px] text-center', hasLeftFixed && 'pinned-cell bg-muted']"
              >{{ t('table.content.indexColumn') }}</TableHead
            >
            <TableHead
              v-for="heading in level"
              :key="heading.column.id"
              :colspan="heading.colSpan"
              :rowspan="heading.rowSpan"
              :scope="heading.isGroup ? 'colgroup' : 'col'"
              :data-column="heading.column.id"
              :data-can-pin="
                canPinLeft(heading) && canPinRight(heading)
                  ? 'both'
                  : canPinColumn(heading)
                    ? 'single'
                    : undefined
              "
              :data-fixed="heading.column.fixed"
              :data-fixed-edge="fixedEdge(heading.column)"
              :data-mobile-fixed="heading.column.fixedOnMobile"
              :data-column-dragging="draggingColumnId === heading.column.id || undefined"
              :data-column-drop="
                dropTargetColumnId === heading.column.id ? dropColumnSide : undefined
              "
              :draggable="canDragColumn(heading) || undefined"
              :style="columnStyle(heading.column)"
              :class="[
                'group/th relative select-none',
                heading.isGroup && 'border-b border-border text-center',
                heading.column.fixed && 'pinned-cell bg-muted',
                heading.column.sortField &&
                  sort?.field === heading.column.sortField &&
                  'bg-[color-mix(in_srgb,var(--accent)_80%,var(--muted))] text-accent-foreground',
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
              @dragstart="onColumnDragStart(heading, $event)"
              @dragover="onColumnDragOver(heading, $event)"
              @dragleave="onColumnDragLeave(heading)"
              @drop="onColumnDrop(heading, $event)"
              @dragend="clearColumnDrag"
            >
              <span
                v-if="canDragColumn(heading)"
                data-slot="column-drag-handle"
                aria-hidden="true"
                class="column-drag-handle"
              >
                <GripVertical class="size-3" />
              </span>
              <span
                v-else-if="columnLockReason(heading)"
                data-slot="column-lock-indicator"
                aria-hidden="true"
                class="column-lock-indicator"
                :title="columnLockReason(heading)"
              >
                <Lock class="size-3" />
              </span>
              <span
                data-slot="column-header-content"
                class="inline-flex items-center gap-1 align-middle"
              >
                <Button
                  v-if="!heading.isGroup && heading.column.sortField"
                  variant="ghost"
                  class="gap-1 px-1 text-xs font-medium hover:bg-transparent"
                  :aria-label="`${heading.column.title}，${nextSortLabel(heading.column)}`"
                  :title="nextSortLabel(heading.column)"
                  :class="
                    sort?.field === heading.column.sortField
                      ? 'font-semibold text-accent-foreground hover:text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  "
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
                    class="size-3.5 shrink-0 transition-opacity"
                    :class="
                      sort?.field === heading.column.sortField
                        ? 'opacity-100'
                        : 'opacity-55 group-hover/button:opacity-100'
                    "
                    aria-hidden="true"
                    data-slot="sort-indicator"
                  />
                </Button>
                <span v-else>{{ heading.column.title }}</span>
                <Tooltip v-if="heading.column.tooltip">
                  <TooltipTrigger as-child>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      data-slot="column-tooltip-trigger"
                      class="size-5 text-muted-foreground/80 hover:bg-transparent hover:text-foreground"
                      :aria-label="
                        t('table.content.columnTooltipLabel', {
                          title: heading.column.title,
                          tooltip: heading.column.tooltip,
                        })
                      "
                      @click.stop
                    >
                      <CircleHelp class="size-3.5" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent class="max-w-xs text-xs leading-relaxed">
                    {{ heading.column.tooltip }}
                  </TooltipContent>
                </Tooltip>
              </span>
              <span
                v-if="canPinColumn(heading)"
                data-slot="column-pin-actions"
                :data-pin-state="heading.column.fixed ?? 'none'"
                aria-hidden="true"
                class="column-pin-actions"
                :class="heading.column.fixed && 'has-pinned'"
                @pointerdown.stop
              >
                <span
                  v-if="canPinLeft(heading)"
                  data-slot="column-pin-trigger"
                  data-pin-side="left"
                  :data-pin-active="heading.column.fixed === 'left' || undefined"
                  :title="
                    heading.column.fixed === 'left'
                      ? t('table.content.unpinLeft')
                      : t('table.content.pinLeft')
                  "
                  class="column-pin-btn"
                  @click.stop="toggleColumnPin(heading.column, 'left')"
                >
                  <ArrowLeftToLine class="size-3" />
                </span>
                <span
                  v-if="canPinRight(heading)"
                  data-slot="column-pin-right-trigger"
                  data-pin-side="right"
                  :data-pin-active="heading.column.fixed === 'right' || undefined"
                  :title="
                    heading.column.fixed === 'right'
                      ? t('table.content.unpinRight')
                      : t('table.content.pinRight')
                  "
                  class="column-pin-btn"
                  @click.stop="toggleColumnPin(heading.column, 'right')"
                >
                  <ArrowRightToLine class="size-3" />
                </span>
              </span>
              <span
                v-if="canCustomizeColumns && !heading.isGroup"
                data-slot="column-resizer"
                aria-hidden="true"
                class="column-resizer"
                :class="resizingColumnId === heading.column.id && 'is-resizing'"
                @pointerdown.stop.prevent="startColumnResize(heading.column, $event)"
                @dblclick.stop.prevent="emit('resizeColumn', heading.column.id, undefined, true)"
                @click.stop
              />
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
        <ContextMenu v-else>
          <ContextMenuTrigger as-child :disabled="!slots['row-context-menu']" class="select-text">
            <TableBody>
              <template v-for="(row, rowIdx) in rows" :key="row.id">
                <TableRow
                  :data-row-id="row.id"
                  :data-depth="row.depth"
                  :data-state="selected.has(row.id) ? 'selected' : undefined"
                  :data-current="
                    highlightCurrentRow &&
                    currentRowId !== null &&
                    currentRowId !== undefined &&
                    String(currentRowId) === row.id
                      ? 'true'
                      : undefined
                  "
                  :data-row-dragging="draggingRowId === row.id || undefined"
                  :data-row-drop="dropTargetRowId === row.id ? dropRowSide : undefined"
                  class="group/row"
                  @click="onRowClick(row, $event)"
                  @dblclick="onRowDblclick(row, $event)"
                  @contextmenu="contextMenuRow = row.record"
                  @dragstart.self="onRowDragStart(row.id, $event)"
                  @dragover="onRowDragOver(row.id, $event)"
                  @dragleave="onRowDragLeave(row.id)"
                  @drop="onRowDrop(row.id, $event)"
                  @dragend="clearRowDrag"
                >
                  <TableCell
                    v-if="selectable"
                    data-system-column="select"
                    :data-fixed="hasLeftFixed ? 'left' : undefined"
                    :data-mobile-fixed="hasMobileLeftFixed || undefined"
                    :style="leadingCellStyle(leadingWidths.selectLeft, 48)"
                    :class="['w-12 text-center', hasLeftFixed && 'pinned-cell bg-card']"
                    ><Checkbox
                      class="mx-auto"
                      :aria-label="t('table.content.selectRow', { label: label(row) })"
                      :model-value="selected.has(row.id)"
                      :disabled="!(isRowSelectable?.(row.record) ?? true)"
                      @update:model-value="emit('select', row.id, $event === true)"
                  /></TableCell>
                  <TableCell
                    v-if="hasDetails"
                    data-system-column="detail"
                    :data-fixed="hasLeftFixed ? 'left' : undefined"
                    :data-mobile-fixed="hasMobileLeftFixed || undefined"
                    :style="leadingCellStyle(leadingWidths.detailLeft, 68)"
                    :class="[hasLeftFixed && 'pinned-cell bg-card']"
                    ><Button
                      data-slot="detail-toggle"
                      variant="ghost"
                      size="icon"
                      class="size-11 md:size-8"
                      :aria-label="
                        expandedIds.has(row.id)
                          ? t('table.content.collapseRowDetail', { label: label(row) })
                          : t('table.content.expandRowDetail', { label: label(row) })
                      "
                      :aria-expanded="expandedIds.has(row.id)"
                      @click="emit('expand', row.id)"
                      ><ChevronRight
                        class="size-4 transition-transform motion-reduce:transition-none"
                        :class="expandedIds.has(row.id) && 'rotate-90'"
                        aria-hidden="true" /></Button
                  ></TableCell>
                  <TableCell
                    v-if="showIndex"
                    data-system-column="index"
                    :data-fixed="hasLeftFixed ? 'left' : undefined"
                    :data-mobile-fixed="hasMobileLeftFixed || undefined"
                    :style="leadingCellStyle(leadingWidths.indexLeft, 52)"
                    :class="[
                      'w-[52px] text-center text-xs tabular-nums text-muted-foreground',
                      hasLeftFixed && 'pinned-cell bg-card',
                    ]"
                  >
                    {{ (indexOffset ?? 0) + rowIdx + 1 }}
                  </TableCell>
                  <TableCell
                    v-for="(column, index) in leaves"
                    :key="column.id"
                    :data-column="column.id"
                    :data-fixed="column.fixed"
                    :data-fixed-edge="fixedEdge(column)"
                    :data-mobile-fixed="column.fixedOnMobile"
                    :style="columnStyle(column)"
                    :class="[
                      'group/cell relative',
                      column.fixed && 'pinned-cell bg-card',
                      rowDraggable && !isTree && index === 0 && 'pl-6',
                    ]"
                  >
                    <span
                      v-if="rowDraggable && !isTree && index === 0"
                      data-slot="row-drag-handle"
                      draggable="true"
                      :title="t('table.content.dragRowTitle', { label: label(row) })"
                      aria-hidden="true"
                      class="row-drag-handle"
                      @dragstart.stop="onRowDragStart(row.id, $event)"
                      @dragend="clearRowDrag"
                    >
                      <GripVertical class="size-3.5" />
                    </span>
                    <div
                      :class="[
                        isTree && index === 0 && 'flex items-center gap-1',
                        column.copyable && !isTree && 'flex items-center gap-1',
                      ]"
                      :style="
                        isTree && index === 0 ? { paddingLeft: `${row.depth * 20}px` } : undefined
                      "
                    >
                      <template v-if="isTree && index === 0">
                        <Button
                          v-if="row.hasChildren"
                          variant="ghost"
                          size="icon"
                          class="size-11 shrink-0 md:size-8"
                          :aria-label="
                            expandedIds.has(row.id)
                              ? t('table.content.collapseNode', { label: label(row) })
                              : t('table.content.expandNode', { label: label(row) })
                          "
                          :aria-expanded="expandedIds.has(row.id)"
                          @click="emit('expand', row.id)"
                          ><ChevronRight
                            class="size-4 transition-transform motion-reduce:transition-none"
                            :class="expandedIds.has(row.id) && 'rotate-90'"
                            aria-hidden="true"
                        /></Button>
                        <span v-else class="size-11 shrink-0 md:size-8" aria-hidden="true" />
                        <span class="sr-only">{{
                          t('table.tree.depthPrefix', { depth: row.depth + 1 })
                        }}</span>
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
                          () =>
                            column.render!({
                              row: row.record,
                              value: cellValue(column, row.record),
                            })
                        "
                      />
                      <TableCellText
                        v-else
                        :text="formattedCellText(column, row.record)"
                        :wrap="column.wrap"
                        :title="column.title"
                        :has-explicit-width="Boolean(column.width || tableWidth)"
                      />
                      <!-- AI modified: keep copy triggers out of default Tab order so unclipped cells obey the table keyboard contract. -->
                      <span
                        v-if="column.copyable && rawCellText(column, row.record)"
                        data-slot="cell-copy-trigger"
                        role="button"
                        tabindex="-1"
                        :aria-label="
                          copiedCellKey === `${row.id}:${column.id}`
                            ? t('table.content.copiedCell', { title: column.title })
                            : t('table.content.copyCell', { title: column.title })
                        "
                        :title="
                          copiedCellKey === `${row.id}:${column.id}`
                            ? t('table.content.copiedTitle')
                            : t('table.content.clickToCopy')
                        "
                        class="cell-copy-trigger"
                        :class="copiedCellKey === `${row.id}:${column.id}` && 'is-copied'"
                        @click.stop="
                          copyCellValue(row.id, column.id, rawCellText(column, row.record))
                        "
                      >
                        <Check
                          v-if="copiedCellKey === `${row.id}:${column.id}`"
                          class="size-3"
                          aria-hidden="true"
                        />
                        <Copy v-else class="size-3" aria-hidden="true" />
                      </span>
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
                        {{
                          t('table.tree.selectedDescendants', {
                            count: selectedDescendants.get(row.id) ?? 0,
                          })
                        }}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
                <TableRow
                  v-if="hasDetails && expandedIds.has(row.id)"
                  data-slot="table-detail-row"
                  class="bg-muted/35 hover:bg-muted/35"
                >
                  <TableCell
                    :colspan="leaves.length + (selectable ? 1 : 0) + (showIndex ? 1 : 0) + 1"
                    class="p-0!"
                  >
                    <div
                      class="detail-content p-4"
                      role="region"
                      :aria-label="t('table.content.detailRegion', { label: label(row) })"
                    >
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
          </ContextMenuTrigger>
          <ContextMenuContent v-if="slots['row-context-menu'] && contextMenuRow">
            <slot name="row-context-menu" :row="contextMenuRow" />
          </ContextMenuContent>
        </ContextMenu>
        <TableFooter
          v-if="!isLoading && rows.length && hasSummary"
          data-slot="table-summary"
          class="border-t border-border bg-muted/60 font-medium text-foreground"
        >
          <TableRow class="hover:bg-transparent">
            <TableCell
              v-if="selectable"
              data-system-column="select"
              :data-fixed="hasLeftFixed ? 'left' : undefined"
              :data-mobile-fixed="hasMobileLeftFixed || undefined"
              :style="leadingCellStyle(leadingWidths.selectLeft, 48)"
              :class="['w-12 text-center', hasLeftFixed && 'pinned-cell bg-muted']"
            />
            <TableCell
              v-if="hasDetails"
              data-system-column="detail"
              :data-fixed="hasLeftFixed ? 'left' : undefined"
              :data-mobile-fixed="hasMobileLeftFixed || undefined"
              :style="leadingCellStyle(leadingWidths.detailLeft, 68)"
              :class="[hasLeftFixed && 'pinned-cell bg-muted']"
            />
            <TableCell
              v-if="showIndex"
              data-system-column="index"
              :data-fixed="hasLeftFixed ? 'left' : undefined"
              :data-mobile-fixed="hasMobileLeftFixed || undefined"
              :style="leadingCellStyle(leadingWidths.indexLeft, 52)"
              :class="['w-[52px] text-center', hasLeftFixed && 'pinned-cell bg-muted']"
            />
            <TableCell
              v-for="(column, index) in leaves"
              :key="column.id"
              :data-summary-column="column.id"
              :data-fixed="column.fixed"
              :data-fixed-edge="fixedEdge(column)"
              :data-mobile-fixed="column.fixedOnMobile"
              :style="columnStyle(column)"
              :class="[
                'tabular-nums text-xs font-semibold',
                column.fixed && 'pinned-cell bg-muted',
              ]"
            >
              {{ summaryCellText(column, index) }}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </TooltipProvider>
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
  height: 65px;
}
@media (min-width: 768px) {
  .tree-table :deep(tbody tr) {
    height: 53px;
  }
}
.pinned-cell {
  position: sticky;
  z-index: 15;
  transition: box-shadow 150ms ease;
}
.table-scroll :deep(thead .pinned-cell) {
  z-index: 30;
}
.table-scroll[data-scrolled-left='true'] .pinned-cell[data-fixed-edge='left'] {
  box-shadow: 6px 0 10px -4px rgba(30, 30, 42, 0.12);
}
.table-scroll[data-scrolled-right='true'] .pinned-cell[data-fixed-edge='right'] {
  box-shadow: -6px 0 10px -4px rgba(30, 30, 42, 0.12);
}
:global(.dark) .table-scroll[data-scrolled-left='true'] .pinned-cell[data-fixed-edge='left'] {
  box-shadow: 6px 0 12px -4px rgba(0, 0, 0, 0.45);
}
:global(.dark) .table-scroll[data-scrolled-right='true'] .pinned-cell[data-fixed-edge='right'] {
  box-shadow: -6px 0 12px -4px rgba(0, 0, 0, 0.45);
}
tbody tr:hover > .pinned-cell,
tbody tr:has([aria-expanded='true']) > .pinned-cell {
  background: color-mix(in srgb, var(--muted) 55%, var(--card));
}
tbody tr[data-current='true'],
tbody tr[data-current='true'] > .pinned-cell {
  background: color-mix(in srgb, var(--accent) 85%, var(--card));
}
[data-state='selected'] > .pinned-cell,
tbody tr[data-state='selected']:hover > .pinned-cell {
  background: var(--accent);
}
/* --- Optional Striped & Bordered Variants --- */
.table-scroll[data-striped='true']
  :deep(
    tbody
      tr:nth-child(even):not([data-state='selected']):not([data-current='true']):not(
        [data-slot='table-detail-row']
      )
  ) {
  background: color-mix(in srgb, var(--muted) 35%, var(--card));
}
.table-scroll[data-striped='true']
  :deep(
    tbody
      tr:nth-child(even):not([data-state='selected']):not([data-current='true']):not(
        [data-slot='table-detail-row']
      )
      > .pinned-cell
  ) {
  background: color-mix(in srgb, var(--muted) 35%, var(--card));
}
.table-scroll[data-bordered='true'] :deep(tbody td),
.table-scroll[data-bordered='true'] :deep(tfoot td) {
  border-right: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
}
.table-scroll[data-bordered='true'] :deep(tbody td:last-child),
.table-scroll[data-bordered='true'] :deep(tfoot td:last-child) {
  border-right: 0;
}
/* AI modified: compact multi-level header tiers while sharing the global 1px header divider system. */
.grouped-table :deep(thead th) {
  height: 32px;
}

/* --- Density Modes --- */
.table-scroll[data-density='compact'] :deep(thead th) {
  height: 30px;
}
.table-scroll[data-density='compact'].grouped-table :deep(thead th) {
  height: 28px;
}
.table-scroll[data-density='compact'] :deep(tbody td) {
  padding-top: 6px;
  padding-bottom: 6px;
}
.table-scroll[data-density='comfortable'] :deep(thead th) {
  height: 44px;
}
.table-scroll[data-density='comfortable'].grouped-table :deep(thead th) {
  height: 36px;
}
.table-scroll[data-density='comfortable'] :deep(tbody td) {
  padding-top: 14px;
  padding-bottom: 14px;
}

/* --- Header Drag Reorder, Pin, and Edge Resize --- */
.column-drag-handle {
  position: absolute;
  left: 2px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted-foreground);
  opacity: 0;
  cursor: grab;
  transition: opacity 150ms ease;
}
th:hover > .column-drag-handle {
  opacity: 0.7;
}
/* AI modified: locked columns explain why they cannot be dragged instead of silently refusing. */
.column-lock-indicator {
  position: absolute;
  left: 2px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted-foreground);
  opacity: 0;
  cursor: help;
  transition: opacity 150ms ease;
}
th:hover > .column-lock-indicator {
  opacity: 0.6;
}
th[data-column-dragging='true'] {
  opacity: 0.55;
}
th[data-column-drop='before'] {
  box-shadow: inset 2px 0 0 0 var(--primary);
}
th[data-column-drop='after'] {
  box-shadow: inset -2px 0 0 0 var(--primary);
}
.column-pin-actions {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border-radius: 5px;
  padding: 1px;
  z-index: 2;
  transition: background-color 150ms ease;
}
th:hover > .column-pin-actions {
  background: color-mix(in srgb, var(--muted) 92%, transparent);
}
.column-pin-btn {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  display: none;
  align-items: center;
  justify-content: center;
  color: var(--muted-foreground);
  opacity: 0.75;
  cursor: pointer;
  transition:
    opacity 150ms ease,
    background-color 150ms ease,
    color 150ms ease;
}
th:hover > .column-pin-actions > .column-pin-btn {
  display: inline-flex;
}
.column-pin-btn[data-pin-active='true'] {
  display: inline-flex;
  opacity: 0.9;
  background: var(--accent);
  color: var(--accent-foreground);
}
.column-pin-btn:hover {
  opacity: 1 !important;
  background: var(--accent);
  color: var(--accent-foreground);
}
.table-scroll :deep(th[data-can-pin='single']) {
  padding-inline-end: 2rem;
}
.table-scroll :deep(th[data-can-pin='both']) {
  padding-inline-end: 3.125rem;
}
.column-resizer {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 6px;
  cursor: col-resize;
  z-index: 5;
  touch-action: none;
}
th.pinned-cell > .column-resizer {
  z-index: 32;
}
th[data-fixed='right'] > .column-resizer {
  left: 0;
  right: auto;
}
.column-resizer::after {
  content: '';
  position: absolute;
  top: 4px;
  bottom: 4px;
  right: 0;
  width: 2px;
  border-radius: 999px;
  background: transparent;
  transition: background-color 150ms ease;
}
th[data-fixed='right'] > .column-resizer::after {
  left: 0;
  right: auto;
}
.column-resizer:hover::after,
.column-resizer.is-resizing::after {
  background: var(--primary);
}
.column-resize-guide {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: var(--primary);
  pointer-events: none;
  z-index: 40;
}
.column-resize-badge {
  position: sticky;
  top: 6px;
  display: inline-block;
  transform: translateX(-50%);
  border-radius: 999px;
  background: var(--primary);
  color: var(--primary-foreground);
  padding: 1px 6px;
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(109, 90, 236, 0.25);
}

/* --- Copyable Cell Trigger --- */
.cell-copy-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  flex-shrink: 0;
  color: var(--muted-foreground);
  opacity: 0;
  cursor: pointer;
  transition:
    opacity 150ms ease,
    background-color 150ms ease,
    color 150ms ease;
}
td:hover .cell-copy-trigger {
  opacity: 0.75;
}
.cell-copy-trigger:hover {
  opacity: 1 !important;
  background: var(--accent);
  color: var(--accent-foreground);
}
.cell-copy-trigger.is-copied {
  opacity: 1 !important;
  color: #15803d;
  background: color-mix(in srgb, #16a34a 14%, transparent);
}
:global(.dark) .cell-copy-trigger.is-copied {
  color: #4ade80;
}

/* --- Body Row Drag Reordering --- */
.row-drag-handle {
  position: absolute;
  left: 4px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted-foreground);
  opacity: 0.35;
  cursor: grab;
  transition: opacity 150ms ease;
}
tbody tr:hover .row-drag-handle {
  opacity: 0.85;
}
tbody tr[data-row-dragging='true'] {
  opacity: 0.55;
}
tbody tr[data-row-drop='before'] > td {
  box-shadow: inset 0 2px 0 0 var(--primary);
}
tbody tr[data-row-drop='after'] > td {
  box-shadow: inset 0 -2px 0 0 var(--primary);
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
  .pinned-cell[data-fixed='left'][data-mobile-fixed='true'] {
    left: var(--table-mobile-left, 0px) !important;
  }
  .column-pin-actions,
  .column-drag-handle,
  .column-lock-indicator,
  .row-drag-handle {
    display: none;
  }
}
</style>
