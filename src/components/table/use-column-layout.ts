import { computed, shallowRef, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import { z } from 'zod';
import type { DataTableColumn, TableDensity } from './types';

export const MAX_STORED_COLUMN_WIDTH = 16384;

const savedLayout = z.object({
  hidden: z.array(z.string()).default([]),
  widths: z.record(z.string(), z.number().int().min(60).max(MAX_STORED_COLUMN_WIDTH)).default({}),
  density: z.enum(['compact', 'default', 'comfortable']).default('default'),
});

export function estimateColumnMinWidth<T>(column: DataTableColumn<T>): number {
  if (column.minWidth !== undefined && Number.isFinite(column.minWidth)) {
    return Math.max(60, Math.min(640, Math.round(column.minWidth)));
  }
  let textWidth = 0;
  for (const ch of column.title) {
    textWidth += ch.charCodeAt(0) > 0x7f ? 12 : 7.2;
  }
  const horizontalPadding = 28;
  const sortSpace = column.sortField ? 24 : 0;
  const tooltipSpace = column.tooltip ? 24 : 0;
  const computed = Math.ceil(textWidth + horizontalPadding + sortSpace + tooltipSpace);
  return Math.max(72, Math.min(360, computed));
}

type ColumnLayout = z.infer<typeof savedLayout>;
const defaults: ColumnLayout = {
  hidden: [],
  widths: {},
  density: 'default',
};

export interface ColumnSetting {
  id: string;
  title: string;
  width?: number;
  minWidth: number;
  maxWidth?: number;
  defaultWidth?: number;
  isVisible: boolean;
  isRequired: boolean;
}

export function useColumnLayout<T>(
  tableId: () => string,
  definitions: () => readonly DataTableColumn<T>[],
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

  // AI modified: restore visibility and widths by stable column ID across locale changes.
  const presentation = computed(() => {
    const settings = definitions().map((column, index) => {
      const isRequired = index === 0 || column.hideable === false;
      const minWidth = estimateColumnMinWidth(column);
      const maxWidth =
        column.maxWidth !== undefined && Number.isFinite(column.maxWidth)
          ? Math.max(minWidth, Math.min(MAX_STORED_COLUMN_WIDTH, Math.round(column.maxWidth)))
          : undefined;
      const savedWidth = layout.value.widths[column.id];
      const clampedSaved =
        savedWidth === undefined
          ? undefined
          : Math.max(minWidth, maxWidth ? Math.min(maxWidth, savedWidth) : savedWidth);
      return {
        id: column.id,
        title: column.title,
        minWidth,
        maxWidth,
        defaultWidth: column.width,
        width: clampedSaved === undefined ? column.width : clampedSaved,
        isRequired,
        isVisible: isRequired || !layout.value.hidden.includes(column.id),
      };
    });
    const columns = definitions().flatMap((column, index) => {
      const setting = settings[index]!;
      return setting.isVisible ? [{ ...column, width: setting.width }] : [];
    });
    return { settings, columns };
  });

  function hasStoredValues(state: ColumnLayout) {
    return Boolean(
      state.hidden.length || Object.keys(state.widths).length || state.density !== 'default',
    );
  }

  function save(next: ColumnLayout) {
    // AI modified: prune removed IDs when editing, and keep a usable in-memory layout when storage is unavailable.
    const byId = new Map(presentation.value.settings.map((column) => [column.id, column]));
    layout.value = {
      hidden: next.hidden.filter((id) => byId.has(id)),
      widths: Object.fromEntries(Object.entries(next.widths).filter(([id]) => byId.has(id))),
      density: next.density,
    };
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
  function setWidth(id: string, width?: number) {
    const widths = { ...layout.value.widths };
    if (width === undefined) delete widths[id];
    else if (Number.isFinite(width)) {
      const setting = presentation.value.settings.find((column) => column.id === id);
      const min = setting?.minWidth ?? 72;
      const max = setting?.maxWidth ?? MAX_STORED_COLUMN_WIDTH;
      widths[id] = Math.max(min, Math.min(max, Math.round(width)));
    } else return;
    save({ ...layout.value, widths });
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
    setWidth,
    setDensity,
    resetLayout: () => {
      clearLegacyKeys();
      save(defaults);
    },
    hasOverrides: computed(() => hasStoredValues(layout.value)),
  };
}
