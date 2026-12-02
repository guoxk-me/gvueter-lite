import type { Ref } from 'vue';

// AI modified: a compound field includes all its focusable children and its open, portalled picker.
export function useFieldFocus(
  root: Readonly<Ref<HTMLElement | null>>,
  blur: () => void,
  isPickerOpen?: Readonly<Ref<boolean>>,
) {
  function onFocusOut(event: FocusEvent) {
    if (isPickerOpen?.value) return;
    if (event.relatedTarget instanceof Node && root.value?.contains(event.relatedTarget)) return;
    blur();
  }

  function afterPickerClose() {
    // Reka restores the trigger synchronously after emitting close-auto-focus.
    queueMicrotask(() => {
      if (
        root.value?.isConnected &&
        !isPickerOpen?.value &&
        !root.value.contains(document.activeElement)
      )
        blur();
    });
  }

  return { onFocusOut, afterPickerClose };
}
