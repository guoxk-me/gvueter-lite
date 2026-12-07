import { nextTick, onBeforeUnmount, onDeactivated, shallowRef, watch, type Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { acquireFullscreenScrollLock, releaseFullscreenScrollLock } from './fullscreen-lock';

// AI modified: fullscreen focus and body scroll locking follow the same table lifecycle.
export function useTableFullscreen(sectionRef: Readonly<Ref<HTMLElement | null>>) {
  const isFullscreen = shallowRef(false);
  const fullscreenLockId = Symbol('table-fullscreen');
  let previousFullscreenFocus: HTMLElement | null = null;
  function focusableInside(container: HTMLElement): HTMLElement[] {
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
      (element) =>
        element.offsetParent !== null ||
        getComputedStyle(element).position === 'fixed' ||
        element === document.activeElement,
    );
  }
  function trapFullscreenFocus(event: KeyboardEvent) {
    if (!isFullscreen.value || !sectionRef.value) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.closest(
        '[role="dialog"]:not([data-fullscreen="true"]), [data-reka-popper-content-wrapper]',
      )
    )
      return;
    const focusables = focusableInside(sectionRef.value);
    if (!focusables.length) {
      event.preventDefault();
      sectionRef.value.focus();
      return;
    }
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (event.shiftKey) {
      if (active === first || active === sectionRef.value || !sectionRef.value.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !sectionRef.value.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }
  function toggleFullscreen() {
    isFullscreen.value = !isFullscreen.value;
  }
  watch(isFullscreen, (active) => {
    if (typeof document === 'undefined') return;
    if (active) {
      const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      previousFullscreenFocus =
        current && !current.closest('[role="dialog"]')
          ? current
          : (sectionRef.value?.querySelector<HTMLElement>(
              '[data-slot="table-view-settings-trigger"]',
            ) ?? null);
      acquireFullscreenScrollLock(fullscreenLockId);
      void nextTick(() => sectionRef.value?.focus());
    } else {
      releaseFullscreenScrollLock(fullscreenLockId);
      const target = previousFullscreenFocus?.isConnected
        ? previousFullscreenFocus
        : (sectionRef.value?.querySelector<HTMLElement>(
            '[data-slot="table-view-settings-trigger"]',
          ) ?? null);
      previousFullscreenFocus = null;
      if (target?.isConnected) void nextTick(() => target.focus());
    }
  });
  useEventListener('keydown', (event: KeyboardEvent) => {
    if (
      event.key === 'Escape' &&
      !event.defaultPrevented &&
      isFullscreen.value &&
      !document.querySelector(
        '[role="dialog"]:not([data-fullscreen="true"]), [role="alertdialog"], [role="listbox"], [data-reka-popper-content-wrapper]',
      )
    ) {
      isFullscreen.value = false;
    }
  });
  onBeforeUnmount(() => releaseFullscreenScrollLock(fullscreenLockId));
  onDeactivated(() => {
    isFullscreen.value = false;
  });
  return { isFullscreen, toggleFullscreen, trapFullscreenFocus };
}
