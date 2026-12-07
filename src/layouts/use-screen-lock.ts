import { computed, shallowRef, watch, type InjectionKey, type Ref } from 'vue';
import { sha256 } from 'js-sha256';
import type { SessionStatus } from '@/auth/session';

export const screenLockKey: InjectionKey<ReturnType<typeof useScreenLock>> = Symbol('screen lock');

// AI modified: a tab remembers the lock for its verified session even while a recovery request fails.
export function useScreenLock(
  context: Readonly<Ref<string | undefined>>,
  status: Readonly<Ref<SessionStatus>>,
) {
  const locked = shallowRef(false);
  const key = computed(() => context.value && 'gvueter.screen-lock.v1:' + sha256(context.value));
  let previousKey: string | undefined;
  function forget(storedKey?: string) {
    try {
      if (storedKey) window.sessionStorage.removeItem(storedKey);
    } catch {
      // AI modified: a verified tab can unlock in memory; a reload checks the stored marker again.
    }
  }
  watch(
    [key, status],
    ([currentKey, state], [, previousState]) => {
      if (currentKey && state === 'authenticated') {
        if (previousKey === currentKey && previousState !== 'anonymous') return;
        if (previousKey !== currentKey) forget(previousKey);
        try {
          locked.value = window.sessionStorage.getItem(currentKey) === '1';
        } catch {
          // When storage cannot be read, require verification before showing the workspace.
          locked.value = true;
        }
        previousKey = currentKey;
      } else if (state === 'anonymous') {
        if (
          previousState === 'signing-out' ||
          previousState === 'restoring' ||
          previousState === 'authenticated'
        ) {
          // AI modified: keep the marker through an unconfirmed logout in case the server still accepts the cookie.
          forget(previousKey);
          previousKey = undefined;
        }
        // AI modified: clear in-memory lock on /login so public WebMCP tools remain available after recovery/change exits.
        locked.value = false;
      }
    },
    { immediate: true, flush: 'sync' },
  );
  function lock() {
    if (!key.value || status.value !== 'authenticated') return false;
    try {
      window.sessionStorage.setItem(key.value, '1');
    } catch {
      return false;
    }
    locked.value = true;
    return true;
  }
  function unlock(verifiedContext: string) {
    if (!key.value || context.value !== verifiedContext || status.value !== 'authenticated') return;
    forget(key.value);
    locked.value = false;
  }
  return { locked, lock, unlock };
}
