// AI modified: explicit imports expose dependencies to type and boundary checks.
import { watch, type Ref } from 'vue';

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
      opener.getClientRects().length &&
      // AI modified: an outgoing popover can still be mounted while its trigger is handing focus to a modal.
      !opener.closest(
        '[role="dialog"][data-state="closed"], [role="menu"][data-state="closed"], [inert]',
      )
    ) {
      opener.focus({ preventScroll: true });
      if (document.activeElement === opener) return;
    }
    document.querySelector<HTMLElement>(fallback)?.focus({ preventScroll: true });
  };
}
