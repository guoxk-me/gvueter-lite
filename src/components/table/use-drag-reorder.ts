import { shallowRef } from 'vue';

export type DropSide = 'before' | 'after';

interface DragReorderOptions {
  axis: 'x' | 'y';
  canDrop: (sourceId: string, targetId: string) => boolean;
  onMove: (sourceId: string, targetId: string, side?: DropSide) => void;
}

// AI modified: the drop side shown by the indicator is the side passed to the reorder command.
export function useDragReorder(options: DragReorderOptions) {
  const draggingId = shallowRef('');
  const dropTargetId = shallowRef('');
  const dropSide = shallowRef<DropSide | undefined>(undefined);

  function start(id: string, event: DragEvent, image?: Element | null) {
    draggingId.value = id;
    dropTargetId.value = '';
    dropSide.value = undefined;
    const transfer = event.dataTransfer;
    if (!transfer) return;
    transfer.setData('text/plain', id);
    transfer.effectAllowed = 'move';
    if (image && typeof transfer.setDragImage === 'function') transfer.setDragImage(image, 20, 20);
  }
  function over(id: string, event: DragEvent) {
    if (!options.canDrop(draggingId.value, id)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const target = event.currentTarget;
    if (target instanceof HTMLElement) {
      const rect = target.getBoundingClientRect();
      const span = options.axis === 'x' ? rect.width : rect.height;
      if (span > 0) {
        dropSide.value =
          options.axis === 'x'
            ? event.clientX < rect.left + rect.width / 2
              ? 'before'
              : 'after'
            : event.clientY < rect.top + rect.height / 2
              ? 'before'
              : 'after';
      } else {
        dropSide.value = undefined;
      }
    }
    dropTargetId.value = id;
  }
  function leave(id: string) {
    if (dropTargetId.value === id) {
      dropTargetId.value = '';
      dropSide.value = undefined;
    }
  }
  function drop(id: string, event: DragEvent) {
    const sourceId = draggingId.value;
    if (!options.canDrop(sourceId, id)) return;
    event.preventDefault();
    const side = dropSide.value;
    clear();
    options.onMove(sourceId, id, side);
  }
  function clear() {
    draggingId.value = '';
    dropTargetId.value = '';
    dropSide.value = undefined;
  }
  return { draggingId, dropTargetId, dropSide, start, over, leave, drop, clear };
}

/** Moves `id` next to `target`; without a side it takes the target's current position. */
export function reorderIds(
  ids: readonly string[],
  id: string,
  target: string,
  side?: DropSide,
): string[] | null {
  if (id === target || !ids.includes(id) || !ids.includes(target)) return null;
  const next = ids.filter((entry) => entry !== id);
  const insertAt =
    side === undefined ? ids.indexOf(target) : next.indexOf(target) + (side === 'after' ? 1 : 0);
  next.splice(insertAt, 0, id);
  return next.every((entry, index) => entry === ids[index]) ? null : next;
}
