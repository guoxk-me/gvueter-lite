import { shallowReactive } from 'vue';
import { sha256 } from 'js-sha256';
import { toast } from 'vue-sonner';
import { t } from '@/locales';

// AI modified: public recovery has no authenticated query context. Keep only an opaque account marker across reloads.
export function usePendingRecovery() {
  const pending = shallowReactive(new Map<string, boolean>());
  function accountKey(username: string) {
    return 'gvueter.recovery.v1:' + sha256(username.trim());
  }
  function has(username: string) {
    if (!username.trim()) return false;
    const key = accountKey(username);
    if (pending.has(key)) return pending.get(key) === true;
    try {
      return sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  }
  function set(username: string, active: boolean) {
    const key = accountKey(username);
    pending.set(key, active);
    try {
      if (active) sessionStorage.setItem(key, '1');
      else sessionStorage.removeItem(key);
    } catch {
      if (active) toast.warning(t('query.storageUnavailable'));
    }
  }
  return { has, set };
}
