import type { Ref } from 'vue';
// AI modified: controlled dialogs opened outside a DialogTrigger must explicitly restore their opener.
export function useOverlayFocus(open: Ref<boolean>, fallback: string) {
  let opener: HTMLElement | null = null;
  watch(
    open,
    (isOpen) => {
      if (isOpen)
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    { flush: 'sync' },
  );
  return () => {
    // AI modified: keyboard shortcuts can start from BODY or an opener that no longer accepts focus.
    if (
      opener &&
      opener !== document.body &&
      opener !== document.documentElement &&
      opener.isConnected &&
      opener.getClientRects().length
    ) {
      opener.focus({ preventScroll: true });
      if (document.activeElement === opener) return;
    }
    document.querySelector<HTMLElement>(fallback)?.focus({ preventScroll: true });
  };
}
