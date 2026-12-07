<script setup lang="ts" generic="T extends object">
import { nextTick } from 'vue';
import { TableHeader, TableRow, TableHead } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  ArrowDown,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUp,
  ArrowUpDown,
  CircleHelp,
  GripVertical,
  Lock,
  Minus,
} from '@lucide/vue';
import { useAppI18n } from '@/locales';
import type { DataTableColumn, TableSort } from './types';
import type { TableHeading } from './table-structure';
import type { ColumnSetting } from './use-column-layout';
import type { useFixedColumns } from './use-fixed-columns';
import { useDragReorder, type DropSide } from './use-drag-reorder';

const props = defineProps<{
  headings: readonly TableHeading<T>[][];
  sort: TableSort | null;
  selectable: boolean;
  isAllSelected: boolean;
  selectedIds: readonly (string | number)[];
  hasSelectableRows: boolean;
  isLoading: boolean;
  isTree: boolean;
  hasDetails: boolean;
  showIndex?: boolean;
  stickyHeader?: boolean;
  columnSettingsMap?: ReadonlyMap<string, ColumnSetting>;
  canCustomizeColumns?: boolean;
  fixedColumns: ReturnType<typeof useFixedColumns<T>>;
  resizingColumnId: string;
  viewport: HTMLElement | null;
}>();
const emit = defineEmits<{
  sort: [column: DataTableColumn<T>];
  selectAll: [selected: boolean];
  moveColumn: [id: string, target: string, side?: DropSide];
  pinColumn: [id: string, side: 'left' | 'right' | 'none'];
  startResize: [column: DataTableColumn<T>, event: PointerEvent];
  resetWidth: [id: string];
}>();
const { t } = useAppI18n();
// AI modified: the header and the body read the same computed column widths and pin offsets.
const {
  hasLeftFixed,
  hasMobileLeftFixed,
  leadingWidths,
  leadingCellStyle,
  columnStyle,
  fixedEdge,
} = props.fixedColumns;
function canDragColumn(heading: TableHeading<T>) {
  if (!props.canCustomizeColumns || heading.isGroup || props.resizingColumnId) return false;
  return (props.columnSettingsMap?.get(heading.column.id)?.peers.length ?? 0) > 1;
}
function columnLockReason(heading: TableHeading<T>) {
  if (!props.canCustomizeColumns || heading.isGroup) return undefined;
  return props.columnSettingsMap?.get(heading.column.id)?.lockReason;
}

const columnDrag = useDragReorder({
  axis: 'x',
  canDrop: (sourceId, targetId) =>
    Boolean(
      sourceId &&
      targetId &&
      sourceId !== targetId &&
      props.columnSettingsMap?.get(sourceId)?.peers.includes(targetId),
    ),
  onMove: (sourceId, targetId, side) => emit('moveColumn', sourceId, targetId, side),
});
function onColumnDragStart(heading: TableHeading<T>, event: DragEvent) {
  if (!canDragColumn(heading)) {
    event.preventDefault();
    return;
  }
  columnDrag.start(heading.column.id, event);
}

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
async function toggleColumnPin(column: DataTableColumn<T>, side: 'left' | 'right') {
  // AI modified: reordering partitions remounts the header cell; restore keyboard focus to the same pin button.
  const shouldRestoreFocus =
    typeof document !== 'undefined' &&
    document.activeElement instanceof HTMLElement &&
    Boolean(document.activeElement.closest('[data-slot="column-pin-actions"]'));
  emit('pinColumn', column.id, column.fixed === side ? 'none' : side);
  if (!shouldRestoreFocus) return;
  await nextTick();
  props.viewport
    ?.querySelector<HTMLElement>(
      `th[data-column="${CSS.escape(column.id)}"] [data-pin-side="${side}"]`,
    )
    ?.focus();
}
function nextSortLabel(column: DataTableColumn<T>) {
  return props.sort?.field !== column.sortField
    ? t('table.content.sortAscHint')
    : props.sort?.direction === 'asc'
      ? t('table.content.sortDescHint')
      : t('table.content.sortClearHint');
}
</script>

<template>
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
        :data-column-dragging="columnDrag.draggingId.value === heading.column.id || undefined"
        :data-column-drop="
          columnDrag.dropTargetId.value === heading.column.id
            ? (columnDrag.dropSide.value ?? 'before')
            : undefined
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
        @dragover="columnDrag.over(heading.column.id, $event)"
        @dragleave="columnDrag.leave(heading.column.id)"
        @drop="columnDrag.drop(heading.column.id, $event)"
        @dragend="columnDrag.clear()"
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
        <span data-slot="column-header-content" class="inline-flex items-center gap-1 align-middle">
          <Button
            v-if="!heading.isGroup && heading.column.sortField"
            variant="ghost"
            class="gap-1 px-1 text-xs font-medium hover:bg-transparent"
            :aria-label="
              t('table.content.sortButtonLabel', {
                title: heading.column.title,
                hint: nextSortLabel(heading.column),
              })
            "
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
          class="column-pin-actions"
          :class="heading.column.fixed && 'has-pinned'"
          @pointerdown.stop
        >
          <Button
            v-if="canPinLeft(heading)"
            type="button"
            variant="ghost"
            size="icon-xs"
            data-slot="column-pin-trigger"
            data-pin-side="left"
            :data-pin-active="heading.column.fixed === 'left' || undefined"
            :aria-pressed="heading.column.fixed === 'left'"
            :aria-label="
              heading.column.fixed === 'left'
                ? t('table.columns.unpinLeftColumn', { title: heading.column.title })
                : t('table.columns.pinLeftColumn', { title: heading.column.title })
            "
            :title="
              heading.column.fixed === 'left'
                ? t('table.content.unpinLeft')
                : t('table.content.pinLeft')
            "
            class="column-pin-btn size-[18px] rounded-[4px] p-0"
            @click.stop="toggleColumnPin(heading.column, 'left')"
          >
            <ArrowLeftToLine class="size-3" aria-hidden="true" />
          </Button>
          <Button
            v-if="canPinRight(heading)"
            type="button"
            variant="ghost"
            size="icon-xs"
            data-slot="column-pin-right-trigger"
            data-pin-side="right"
            :data-pin-active="heading.column.fixed === 'right' || undefined"
            :aria-pressed="heading.column.fixed === 'right'"
            :aria-label="
              heading.column.fixed === 'right'
                ? t('table.columns.unpinRightColumn', { title: heading.column.title })
                : t('table.columns.pinRightColumn', { title: heading.column.title })
            "
            :title="
              heading.column.fixed === 'right'
                ? t('table.content.unpinRight')
                : t('table.content.pinRight')
            "
            class="column-pin-btn size-[18px] rounded-[4px] p-0"
            @click.stop="toggleColumnPin(heading.column, 'right')"
          >
            <ArrowRightToLine class="size-3" aria-hidden="true" />
          </Button>
        </span>
        <span
          v-if="canCustomizeColumns && !heading.isGroup"
          data-slot="column-resizer"
          aria-hidden="true"
          class="column-resizer"
          :class="resizingColumnId === heading.column.id && 'is-resizing'"
          @pointerdown.stop.prevent="emit('startResize', heading.column, $event)"
          @dblclick.stop.prevent="emit('resetWidth', heading.column.id)"
          @click.stop
        />
      </TableHead>
    </TableRow>
  </TableHeader>
</template>
<style scoped>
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
th:hover > .column-pin-actions,
th:focus-within > .column-pin-actions {
  background: color-mix(in srgb, var(--muted) 92%, transparent);
}
.column-pin-btn {
  color: var(--muted-foreground);
  opacity: 0;
  pointer-events: none;
  transition:
    opacity 150ms ease,
    background-color 150ms ease,
    color 150ms ease;
}
th:hover > .column-pin-actions > .column-pin-btn,
th:focus-within > .column-pin-actions > .column-pin-btn {
  opacity: 0.75;
  pointer-events: auto;
}
.column-pin-btn[data-pin-active='true'] {
  opacity: 0.9;
  pointer-events: auto;
  background: var(--accent);
  color: var(--accent-foreground);
}
.column-pin-btn:hover,
.column-pin-btn:focus-visible {
  opacity: 1 !important;
  pointer-events: auto;
  background: var(--accent);
  color: var(--accent-foreground);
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
@media (max-width: 639px) {
  .column-pin-actions,
  .column-drag-handle,
  .column-lock-indicator {
    display: none;
  }
}
</style>
