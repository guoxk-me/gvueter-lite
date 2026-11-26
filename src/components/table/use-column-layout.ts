import { computed, shallowRef, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import { z } from 'zod';
import { t } from '@/locales';
import { reorderIds, type DropSide } from './use-drag-reorder';
import type { DataTableColumn, TableDensity } from './types';

export const MAX_STORED_COLUMN_WIDTH = 16384;

const savedLayout = z.object({
  hidden: z.array(z.string()).default([]),
  order: z.array(z.string()).default([]),
  widths: z.record(z.string(), z.number().int().min(60).max(MAX_STORED_COLUMN_WIDTH)).default({}),
  pinned: z.record(z.string(), z.enum(['left', 'right', 'none'])).default({}),
  density: z.enum(['compact', 'default', 'comfortable']).default('default'),
});

// AI modified: estimate intrinsic header minimum width from title glyphs and optional sort/tooltip/pin slots.
export function estimateColumnMinWidth<T>(
  column: DataTableColumn<T>,
  options: { pinButtonCount?: number } = {},
): number {
  if (column.minWidth !== undefined && Number.isFinite(column.minWidth)) {
    return Math.max(60, Math.min(640, Math.round(column.minWidth)));
  }
  let textWidth = 0;
  for (const ch of column.title) {
    textWidth += ch.charCodeAt(0) > 0x7f ? 12 : 7.2;
  }
  const pinCount = options.pinButtonCount ?? 0;
  const horizontalPadding = pinCount >= 2 ? 64 : pinCount === 1 ? 46 : 28;
  const sortSpace = column.sortField ? 24 : 0;
  const tooltipSpace = column.tooltip ? 24 : 0;
  const computed = Math.ceil(textWidth + horizontalPadding + sortSpace + tooltipSpace);
  return Math.max(72, Math.min(360, computed));
}

type ColumnLayout = z.infer<typeof savedLayout>;
const defaults: ColumnLayout = {
  hidden: [],
  order: [],
  widths: {},
  pinned: {},
  density: 'default',
};

export interface ColumnSetting {
  id: string;
  title: string;
  group: string;
  width?: number;
  minWidth: number;
  defaultWidth?: number;
  fixed?: 'left' | 'right';
  defaultFixed?: 'left' | 'right';
  canPin: boolean;
  canPinLeft: boolean;
  canPinRight: boolean;
  isVisible: boolean;
  isRequired: boolean;
  lockReason?: string;
  peers: readonly string[];
}

export function useColumnLayout<T>(
  tableId: () => string,
  definitions: () => readonly DataTableColumn<T>[],
  lockFirstColumn: () => boolean = () => false,
  legacyIds: () => readonly string[] = () => [],
) {
  const storageKey = computed(() => `gvueter-lite:table-layout:v1:${tableId()}`);
  const layout = shallowRef<ColumnLayout>(defaults);
  function clearLegacyKeys() {
    for (const legacyId of legacyIds()) {
      if (!legacyId || legacyId === tableId()) continue;
      try {
        localStorage.removeItem(`gvueter-lite:table-layout:v1:${legacyId}`);
      } catch {
        /* Storage is optional. */
      }
    }
  }
  function restoreLayout() {
    try {
      const raw = localStorage.getItem(storageKey.value);
      if (raw !== null) {
        const checked = savedLayout.safeParse(JSON.parse(raw));
        layout.value = checked.success ? checked.data : defaults;
        return;
      }
      // AI modified: parse each legacy key independently and delete legacy keys only after writing the new key succeeds.
      for (const legacyId of legacyIds()) {
        if (!legacyId || legacyId === tableId()) continue;
        const legacyKey = `gvueter-lite:table-layout:v1:${legacyId}`;
        let legacyRaw: string | null = null;
        try {
          legacyRaw = localStorage.getItem(legacyKey);
        } catch {
          continue;
        }
        if (legacyRaw === null) continue;
        let checked: ReturnType<typeof savedLayout.safeParse>;
        try {
          checked = savedLayout.safeParse(JSON.parse(legacyRaw));
        } catch {
          continue;
        }
        if (checked.success) {
          layout.value = checked.data;
          try {
            localStorage.setItem(storageKey.value, JSON.stringify(checked.data));
            clearLegacyKeys();
          } catch {
            /* Keep legacy keys intact when storage cannot persist the migrated layout. */
          }
          return;
        }
      }
      layout.value = defaults;
    } catch {
      layout.value = defaults;
    }
  }
  watch(storageKey, restoreLayout, { immediate: true, flush: 'sync' });
  useEventListener('storage', (event) => {
    if (event.key === storageKey.value || event.key === null) restoreLayout();
  });

  // AI modified: reorder only sibling leaves in the same fixed partition so grouped headings stay intact.
  const presentation = computed(() => {
    const settings: ColumnSetting[] = [];
    const ranks = new Map(layout.value.order.map((id, index) => [id, index]));
    let first = definitions()[0];
    while (first?.children?.length) first = first.children[0];
    // AI modified: the first column must stay visible, but only tree hierarchy columns and explicit locks keep their position.
    const isRequired = (column: DataTableColumn<T>, fixed?: 'left' | 'right') =>
      column.id === first?.id || column.hideable === false || Boolean(fixed);
    const isTreeHierarchy = (column: DataTableColumn<T>) =>
      lockFirstColumn() && column.id === first?.id;
    const lockReason = (column: DataTableColumn<T>) =>
      column.lockPosition
        ? t('table.columns.lockPosition')
        : isTreeHierarchy(column)
          ? t('table.columns.lockHierarchyPosition')
          : undefined;
    const pinCapabilities = (column: DataTableColumn<T>, group: string) => {
      if (group || column.children || column.lockPosition) {
        return { canPinLeft: false, canPinRight: false };
      }
      if (isTreeHierarchy(column)) {
        return { canPinLeft: true, canPinRight: false };
      }
      return { canPinLeft: true, canPinRight: true };
    };
    const resolveFixed = (
      column: DataTableColumn<T>,
      group: string,
    ): DataTableColumn<T>['fixed'] => {
      const { canPinLeft, canPinRight } = pinCapabilities(column, group);
      if (!canPinLeft && !canPinRight) return column.fixed;
      const override = layout.value.pinned[column.id];
      if (override === 'none') return undefined;
      if (override === 'left' && canPinLeft) return 'left';
      if (override === 'right' && canPinRight) return 'right';
      return column.fixed;
    };

    function visit(branch: readonly DataTableColumn<T>[], group: string): DataTableColumn<T>[] {
      const orderedBranch = !group
        ? [
            ...branch.filter((col) => !col.children && resolveFixed(col, group) === 'left'),
            ...branch.filter((col) => col.children || resolveFixed(col, group) === undefined),
            ...branch.filter((col) => !col.children && resolveFixed(col, group) === 'right'),
          ]
        : branch;

      const columns: DataTableColumn<T>[] = [];
      const pools = new Map<DataTableColumn<T>['fixed'], DataTableColumn<T>[]>();
      for (const column of orderedBranch) {
        if (column.children || lockReason(column)) continue;
        const fixed = resolveFixed(column, group);
        const peers = pools.get(fixed) ?? [];
        peers.push(column);
        pools.set(fixed, peers);
      }
      for (const peers of pools.values())
        peers.sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity));
      const positions = new Map<DataTableColumn<T>['fixed'], number>();
      for (const declared of orderedBranch) {
        if (declared.children) {
          const children = visit(
            declared.children,
            [group, declared.title].filter(Boolean).join(' / '),
          );
          if (children.length) columns.push({ ...declared, children });
          continue;
        }
        const declaredFixed = resolveFixed(declared, group);
        const peers = lockReason(declared) ? [] : (pools.get(declaredFixed) ?? []);
        const index = positions.get(declaredFixed) ?? 0;
        const column = peers[index] ?? declared;
        if (peers.length) positions.set(declaredFixed, index + 1);
        const fixed = resolveFixed(column, group);
        const { canPinLeft, canPinRight } = pinCapabilities(column, group);
        const minWidth = estimateColumnMinWidth(column, {
          pinButtonCount: (canPinLeft ? 1 : 0) + (canPinRight ? 1 : 0),
        });
        const required = isRequired(column, fixed);
        const isVisible = required || !layout.value.hidden.includes(column.id);
        const customWidth = Object.hasOwn(layout.value.widths, column.id)
          ? Math.max(minWidth, layout.value.widths[column.id]!)
          : column.width;
        const effectiveWidth = fixed && !customWidth ? Math.max(160, minWidth) : customWidth;
        settings.push({
          id: column.id,
          title: column.title,
          group,
          width: effectiveWidth,
          minWidth,
          defaultWidth: column.width,
          fixed,
          defaultFixed: column.fixed,
          canPin: canPinLeft || canPinRight,
          canPinLeft,
          canPinRight,
          isVisible,
          isRequired: required,
          lockReason: lockReason(column),
          peers: peers.map((peer) => peer.id),
        });
        if (isVisible) {
          columns.push(
            effectiveWidth === column.width && fixed === column.fixed
              ? column
              : { ...column, width: effectiveWidth, fixed },
          );
        }
      }
      return columns;
    }
    const columns = visit(definitions(), '');
    return { columns, settings };
  });

  function hasStoredValues(state: ColumnLayout) {
    return Boolean(
      state.hidden.length ||
      state.order.length ||
      Object.keys(state.widths).length ||
      Object.keys(state.pinned).length ||
      state.density !== 'default',
    );
  }

  function save(next: ColumnLayout, persist = true) {
    // AI modified: prune removed IDs when editing, and keep a usable in-memory layout when storage is unavailable.
    const byId = new Map(presentation.value.settings.map((column) => [column.id, column]));
    const pinned = Object.fromEntries(
      Object.entries(next.pinned).filter(([id, side]) => {
        const setting = byId.get(id);
        if (!setting || !setting.canPin) return false;
        if (side === 'left' && !setting.canPinLeft) return false;
        if (side === 'right' && !setting.canPinRight) return false;
        const effective = side === 'none' ? undefined : side;
        return effective !== setting.defaultFixed;
      }),
    );
    layout.value = {
      hidden: next.hidden.filter((id) => byId.has(id)),
      order: next.order.filter((id) => byId.has(id)),
      widths: Object.fromEntries(Object.entries(next.widths).filter(([id]) => byId.has(id))),
      pinned,
      density: next.density,
    };
    if (!persist) return;
    try {
      if (hasStoredValues(layout.value))
        localStorage.setItem(storageKey.value, JSON.stringify(layout.value));
      else localStorage.removeItem(storageKey.value);
    } catch {
      /* Storage is optional. */
    }
  }
  function setVisible(id: string, visible: boolean) {
    if (!presentation.value.settings.some((column) => column.id === id && !column.isRequired))
      return;
    const hidden = layout.value.hidden.filter((columnId) => columnId !== id);
    if (!visible) hidden.push(id);
    save({ ...layout.value, hidden });
  }
  function setAllVisible(visible: boolean) {
    const hidden = visible
      ? []
      : presentation.value.settings
          .filter((column) => !column.isRequired)
          .map((column) => column.id);
    save({ ...layout.value, hidden });
  }
  function moveColumn(id: string, target: string, side?: DropSide) {
    const peers = presentation.value.settings.find((column) => column.id === id)?.peers;
    if (!peers) return;
    const order = reorderIds(peers, id, target, side);
    if (!order) return;
    save({
      ...layout.value,
      order: [...layout.value.order.filter((peer) => !peers.includes(peer)), ...order],
    });
  }
  function setWidth(
    id: string,
    width?: number,
    persist = true,
    baselineWidths?: Readonly<Record<string, number>>,
  ) {
    const widths = { ...layout.value.widths };
    if (baselineWidths) {
      for (const [colId, colWidth] of Object.entries(baselineWidths)) {
        if (colId === id || Object.hasOwn(widths, colId) || !Number.isFinite(colWidth)) continue;
        const min =
          presentation.value.settings.find((column) => column.id === colId)?.minWidth ?? 72;
        widths[colId] = Math.max(min, Math.min(MAX_STORED_COLUMN_WIDTH, Math.round(colWidth)));
      }
    }
    if (width === undefined) delete widths[id];
    else if (Number.isFinite(width)) {
      const min = presentation.value.settings.find((column) => column.id === id)?.minWidth ?? 72;
      widths[id] = Math.max(min, Math.min(MAX_STORED_COLUMN_WIDTH, Math.round(width)));
    } else return;
    save({ ...layout.value, widths }, persist);
  }
  function setFixed(id: string, fixed?: 'left' | 'right' | 'none') {
    const setting = presentation.value.settings.find((column) => column.id === id);
    if (!setting?.canPin) return;
    if (fixed === 'left' && !setting.canPinLeft) return;
    if (fixed === 'right' && !setting.canPinRight) return;
    const pinned = { ...layout.value.pinned };
    const nextSide = fixed === 'none' ? undefined : fixed;
    if (nextSide === setting.defaultFixed) delete pinned[id];
    else pinned[id] = fixed ?? 'none';
    // AI modified: pinning a previously hidden column clears its hidden entry so later unpinning keeps it visible.
    const hidden =
      nextSide === 'left' || nextSide === 'right'
        ? layout.value.hidden.filter((columnId) => columnId !== id)
        : layout.value.hidden;
    save({ ...layout.value, pinned, hidden });
  }
  function setDensity(density: TableDensity) {
    if (!['compact', 'default', 'comfortable'].includes(density)) return;
    save({ ...layout.value, density });
  }
  return {
    presentation,
    density: computed(() => layout.value.density),
    setVisible,
    setAllVisible,
    moveColumn,
    setWidth,
    setFixed,
    setDensity,
    resetLayout: () => {
      clearLegacyKeys();
      save(defaults);
    },
    hasCustomWidths: computed(() =>
      presentation.value.settings.some(
        (column) => column.isVisible && Object.hasOwn(layout.value.widths, column.id),
      ),
    ),
    hasPinnedColumns: computed(() =>
      presentation.value.settings.some((column) => column.isVisible && Boolean(column.fixed)),
    ),
    hasOverrides: computed(() => hasStoredValues(layout.value)),
  };
}
