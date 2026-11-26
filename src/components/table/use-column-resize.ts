import { onBeforeUnmount, shallowRef, type Ref } from 'vue';
import type { DataTableColumn } from './types';

interface ColumnResizeOptions<T> {
  enabled: () => boolean;
  hasCustomWidths?: () => boolean;
  viewport: Readonly<Ref<HTMLElement | null>>;
  settingMinWidth: (column: DataTableColumn<T>) => number;
  onResize: (
    id: string,
    width: number | undefined,
    persist: boolean,
    baselineWidths?: Readonly<Record<string, number>>,
  ) => void;
}

// AI modified: pointer moves update only the guide; layout recalculation is throttled to one frame.
export function useColumnResize<T>(options: ColumnResizeOptions<T>) {
  const resizingColumnId = shallowRef('');
  const resizingWidth = shallowRef(0);
  const resizeGuideX = shallowRef<number | null>(null);
  let stopListeners: (() => void) | null = null;
  let frame = 0;

  function cleanupResize() {
    stopListeners?.();
    stopListeners = null;
    cancelAnimationFrame(frame);
    frame = 0;
    resizingColumnId.value = '';
    resizingWidth.value = 0;
    resizeGuideX.value = null;
  }
  function guideX(clientX: number) {
    const viewport = options.viewport.value;
    if (!viewport) return null;
    return clientX - viewport.getBoundingClientRect().left + viewport.scrollLeft;
  }
  function measuredMinWidth(cell: HTMLElement | null | undefined, fallback: number) {
    const headerContent = cell?.querySelector<HTMLElement>('[data-slot="column-header-content"]');
    if (!cell || !headerContent) return fallback;
    const style = getComputedStyle(cell);
    const padX =
      (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
    const contentWidth = headerContent.scrollWidth || headerContent.getBoundingClientRect().width;
    return contentWidth > 0 ? Math.ceil(contentWidth + padX + 2) : fallback;
  }
  function startColumnResize(column: DataTableColumn<T>, event: PointerEvent) {
    if (!options.enabled()) return;
    cleanupResize();
    const handle = event.currentTarget as HTMLElement | null;
    const cell = handle?.closest('th');
    // AI modified: start from actual rendered cell width so wide-screen surplus distribution never shrinks on drag.
    const renderedWidth = cell?.getBoundingClientRect().width ?? 0;
    const startWidth = renderedWidth > 0 ? renderedWidth : (column.width ?? 160);
    const startX = event.clientX;
    const invert = column.fixed === 'right' ? -1 : 1;
    const settingMin = options.settingMinWidth(column);
    const minWidth = Math.max(settingMin, measuredMinWidth(cell, settingMin));
    resizingColumnId.value = column.id;
    resizingWidth.value = Math.round(startWidth);
    resizeGuideX.value = guideX(event.clientX);

    // AI modified: on first drag without custom widths, snapshot sibling rendered widths so the table never jumps narrower.
    let baselineWidths: Record<string, number> | undefined;
    if (!options.hasCustomWidths?.()) {
      const heads = options.viewport.value?.querySelectorAll<HTMLElement>('thead th[data-column]');
      if (heads?.length) {
        const snapshot: Record<string, number> = {};
        for (const head of heads) {
          const id = head.dataset.column;
          if (!id || id === column.id) continue;
          const width = Math.round(head.getBoundingClientRect().width);
          if (width > 0) snapshot[id] = width;
        }
        if (Object.keys(snapshot).length > 0) baselineWidths = snapshot;
      }
    }

    let moved = false;
    const flush = () => {
      frame = 0;
      options.onResize(column.id, resizingWidth.value, false, baselineWidths);
    };
    const onMove = (moveEvent: PointerEvent) => {
      const delta = (moveEvent.clientX - startX) * invert;
      resizingWidth.value = Math.max(minWidth, Math.round(startWidth + delta));
      moved = true;
      resizeGuideX.value = guideX(moveEvent.clientX);
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const onUp = () => {
      const finalWidth = resizingWidth.value;
      cleanupResize();
      if (moved) options.onResize(column.id, finalWidth, true, baselineWidths);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    window.addEventListener('pointercancel', onUp, { once: true });
    stopListeners = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }
  onBeforeUnmount(cleanupResize);
  return { resizingColumnId, resizingWidth, resizeGuideX, startColumnResize };
}
