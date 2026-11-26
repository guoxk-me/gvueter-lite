import { computed, type CSSProperties, type Ref } from 'vue';
import type { DataTableColumn } from './types';

export const SYSTEM_COLUMN_WIDTHS = { select: 48, detail: 68, index: 52 } as const;
export const DEFAULT_COLUMN_WIDTH = 160;

export interface FixedColumnSource<T> {
  readonly leaves: readonly DataTableColumn<T>[];
  readonly selectable: boolean;
  readonly hasDetails: boolean;
  readonly showIndex?: boolean;
  readonly hasCustomWidths?: boolean;
  readonly hasPinnedColumns?: boolean;
}

export interface ColumnPlacement {
  style: CSSProperties;
  edge?: 'left' | 'right';
}

// AI modified: sticky offsets, widths and edges are derived once per layout change instead of once per cell.
export function useFixedColumns<T>(
  source: FixedColumnSource<T>,
  viewportWidth: Readonly<Ref<number>>,
) {
  const hasLeftFixed = computed(() => source.leaves.some((column) => column.fixed === 'left'));
  const hasMobileLeftFixed = computed(() =>
    source.leaves.some((column) => column.fixed === 'left' && column.fixedOnMobile),
  );
  const leadingWidths = computed(() => {
    const select = source.selectable ? SYSTEM_COLUMN_WIDTHS.select : 0;
    const detail = source.hasDetails ? SYSTEM_COLUMN_WIDTHS.detail : 0;
    const index = source.showIndex ? SYSTEM_COLUMN_WIDTHS.index : 0;
    return {
      selectLeft: 0,
      detailLeft: select,
      indexLeft: select + detail,
      total: select + detail + index,
    };
  });
  const leadingPinnedWidth = computed(() => (hasLeftFixed.value ? leadingWidths.value.total : 0));
  const mobileLeadingWidth = computed(() =>
    hasMobileLeftFixed.value ? leadingWidths.value.total : 0,
  );
  function leadingCellStyle(offset: number, width: number): CSSProperties {
    return {
      width: `${width}px`,
      ...(hasLeftFixed.value ? { left: `${offset}px`, '--table-mobile-left': `${offset}px` } : {}),
    };
  }
  // AI modified: keyboard scrolling must reserve pinned columns, including reverse Tab on narrow screens.
  const pinnedWidths = computed(() => {
    const widths = {
      left: leadingPinnedWidth.value,
      mobileLeft: mobileLeadingWidth.value,
      right: 0,
    };
    for (const column of source.leaves) {
      if (column.fixed === 'left') {
        widths.left += column.width ?? 0;
        if (column.fixedOnMobile) widths.mobileLeft += column.width ?? 0;
      } else if (column.fixed === 'right') widths.right += column.width ?? 0;
    }
    return widths;
  });
  const rawTableWidth = computed(() =>
    source.hasCustomWidths ||
    source.hasPinnedColumns ||
    source.leaves.every((column) => column.width)
      ? source.leaves.reduce(
          (sum, column) => sum + (column.width ?? DEFAULT_COLUMN_WIDTH),
          leadingWidths.value.total,
        )
      : undefined,
  );
  // AI modified: distribute surplus viewport width only to unpinned business columns so system and sticky columns keep exact declared pixel widths from first render.
  const effectiveColumnWidths = computed(() => {
    const map = new Map<string, number>();
    if (rawTableWidth.value === undefined) return map;
    const unpinned = source.leaves.filter((column) => !column.fixed);
    const surplus =
      !source.hasCustomWidths && unpinned.length > 0 && viewportWidth.value > rawTableWidth.value
        ? viewportWidth.value - rawTableWidth.value
        : 0;
    const share = surplus > 0 ? Math.floor(surplus / unpinned.length) : 0;
    const remainder = surplus > 0 ? surplus - share * unpinned.length : 0;
    const lastUnpinnedId = unpinned.at(-1)?.id;
    for (const column of source.leaves) {
      const base = column.width ?? DEFAULT_COLUMN_WIDTH;
      const extra = !column.fixed ? share + (column.id === lastUnpinnedId ? remainder : 0) : 0;
      map.set(column.id, base + extra);
    }
    return map;
  });
  const tableWidth = computed(() => {
    if (rawTableWidth.value === undefined) return undefined;
    let total = leadingWidths.value.total;
    for (const column of source.leaves)
      total += effectiveColumnWidths.value.get(column.id) ?? column.width ?? DEFAULT_COLUMN_WIDTH;
    return total;
  });
  const placements = computed(() => {
    const leaves = source.leaves;
    const rightOffsets = new Map<string, number>();
    let right = 0;
    for (let index = leaves.length - 1; index >= 0; index--) {
      const column = leaves[index]!;
      if (column.fixed !== 'right') continue;
      rightOffsets.set(column.id, right);
      right += column.width ?? 0;
    }
    let lastLeftId = '';
    for (const column of leaves) if (column.fixed === 'left') lastLeftId = column.id;
    const firstRightId = leaves.find((column) => column.fixed === 'right')?.id ?? '';
    let left = leadingPinnedWidth.value;
    let mobileLeft = mobileLeadingWidth.value;
    const map = new Map<string, ColumnPlacement>();
    for (const column of leaves) {
      const width = effectiveColumnWidths.value.get(column.id) ?? column.width;
      const style: CSSProperties = {
        textAlign: column.align,
        width: width ? `${width}px` : undefined,
      };
      let edge: ColumnPlacement['edge'];
      if (column.fixed === 'left') {
        style.left = `${left}px`;
        if (column.fixedOnMobile) {
          style['--table-mobile-left'] = `${mobileLeft}px`;
          mobileLeft += column.width ?? 0;
        }
        left += column.width ?? 0;
        if (column.id === lastLeftId) edge = 'left';
      } else if (column.fixed === 'right') {
        style.right = `${rightOffsets.get(column.id) ?? 0}px`;
        if (column.id === firstRightId) edge = 'right';
      }
      map.set(column.id, { style, edge });
    }
    return map;
  });
  function columnStyle(column: DataTableColumn<T>): CSSProperties | undefined {
    return placements.value.get(column.id)?.style;
  }
  function fixedEdge(column: DataTableColumn<T>) {
    return placements.value.get(column.id)?.edge;
  }
  function columnWidth(column: DataTableColumn<T>) {
    return effectiveColumnWidths.value.get(column.id) ?? column.width ?? DEFAULT_COLUMN_WIDTH;
  }
  return {
    hasLeftFixed,
    hasMobileLeftFixed,
    leadingWidths,
    leadingCellStyle,
    pinnedWidths,
    tableWidth,
    columnStyle,
    columnWidth,
    fixedEdge,
  };
}
