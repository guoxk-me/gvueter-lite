// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, inject, readonly, shallowRef, type InjectionKey } from 'vue';

import type { AccountSession, LoginCredentials, SessionGateway } from '../api/auth/contracts';
import { ApiError } from '../http';

export type SessionStatus =
  | 'unknown'
  | 'restoring'
  | 'authenticated'
  | 'anonymous'
  | 'recovery-error'
  | 'signing-out'
  | 'logout-pending'
  | 'changed';
export const logoutPendingKey = 'gvueter.logout-pending.v1';
export const sessionEventKey = 'gvueter.session-event.v1';
type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// AI modified: production stays closed until a real gateway is explicitly connected.
export const unavailableSessionGateway: SessionGateway = {
  async restore() {
    return null;
  },
  async login() {
    throw new Error('登录服务尚未接入，请稍后再试。');
  },
  async logout() {
    throw new Error('退出服务尚未接入，请稍后再试。');
  },
};

export function createSession(gateway: SessionGateway, storage?: SessionStorage) {
  const status = shallowRef<SessionStatus>('unknown');
  const account = shallowRef<AccountSession | null>(null);
  const message = shallowRef('');
  const isSigningIn = shallowRef(false);
  const identity = computed(() =>
    account.value && status.value === 'authenticated'
      ? { accountId: account.value.user.id, context: account.value.authContext }
      : null,
  );
  let generation = 0;
  let pendingContext: string | null = null;
  let controller: AbortController | undefined;
  let restoration: Promise<void> | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;

  function clearAccount() {
    generation++;
    controller?.abort();
    restoration = undefined;
    clearTimeout(expiryTimer);
    account.value = null;
    isSigningIn.value = false;
  }
  function announce() {
    // Notifications invalidate other windows; they never carry identity or prove authentication.
    try {
      storage?.setItem(sessionEventKey, crypto.randomUUID());
    } catch {
      /* Focus checks remain available. */
    }
  }
  function readPending(): string | null {
    return storage?.getItem(logoutPendingKey) ?? null;
  }
  function checkSessionStorage() {
    try {
      storage?.setItem('gvueter.session-storage-check', '1');
      storage?.removeItem('gvueter.session-storage-check');
    } catch {
      throw new Error('无法保存本地会话状态，请检查浏览器存储后重试。');
    }
  }
  function accept(session: AccountSession) {
    if (session.expiresAt <= Date.now()) throw new Error('会话已过期，请重新登录。');
    checkSessionStorage();
    account.value = session;
    status.value = 'authenticated';
    message.value = '';
    clearTimeout(expiryTimer);
    // Clamp long remembered sessions to the browser timer limit and verify instead of guessing validity.
    expiryTimer = setTimeout(
      () => void restore(true),
      Math.min(session.expiresAt - Date.now(), 2_147_483_647),
    );
  }
  async function restore(force = false): Promise<void> {
    if (isSigningIn.value) return;
    if (restoration) return restoration;
    if (['signing-out', 'logout-pending', 'changed'].includes(status.value)) return;
    if (!force && status.value !== 'unknown') return;
    try {
      pendingContext = readPending();
      if (pendingContext) {
        clearAccount();
        status.value = 'logout-pending';
        return;
      }
    } catch {
      clearAccount();
      status.value = 'recovery-error';
      message.value = '无法读取本地会话状态，请检查浏览器存储后重试。';
      return;
    }
    const previous = account.value;
    if (!previous || previous.expiresAt <= Date.now()) {
      account.value = null;
      status.value = 'restoring';
    }
    const turn = generation;
    const request = new AbortController();
    controller = request;
    const operation = (async () => {
      try {
        const session = await gateway.restore(request.signal);
        if (turn !== generation) return;
        if (previous && session && previous.authContext !== session.authContext) {
          clearAccount();
          status.value = 'changed';
        } else if (session) accept(session);
        else {
          clearAccount();
          status.value = 'anonymous';
        }
      } catch (error) {
        if (turn !== generation) return;
        clearAccount();
        status.value = 'recovery-error';
        // AI modified: keep response-contract diagnostics out of the recovery screen while preserving the closed gate.
        message.value =
          error instanceof ApiError && error.kind === 'contract'
            ? '登录状态暂时无法确认，请稍后重试。'
            : error instanceof Error
              ? error.message
              : '会话恢复失败，请重试。';
      }
    })();
    restoration = operation;
    await operation;
    if (restoration === operation) restoration = undefined;
  }

  async function login(credentials: LoginCredentials): Promise<boolean> {
    if (isSigningIn.value || status.value !== 'anonymous') return false;
    const turn = ++generation;
    const request = new AbortController();
    controller = request;
    isSigningIn.value = true;
    message.value = '';
    try {
      // A writable marker is required before entering, so an uncertain logout can survive refresh.
      checkSessionStorage();
      const session = await gateway.login(credentials, request.signal);
      if (turn !== generation) return false;
      // A deliberate new login resolves this window's pending exit, never merely opening the form.
      if (pendingContext && readPending() === pendingContext) storage?.removeItem(logoutPendingKey);
      pendingContext = null;
      accept(session);
      announce();
      return true;
    } catch (error) {
      if (turn !== generation) return false;
      message.value = error instanceof Error ? error.message : '登录失败，请重试。';
      throw error;
    } finally {
      if (turn === generation) isSigningIn.value = false;
    }
  }
  function cancelLogin() {
    if (!isSigningIn.value) return;
    clearAccount();
    status.value = 'anonymous';
  }
  async function logout(): Promise<void> {
    if (status.value === 'signing-out') return;
    const context = pendingContext ?? account.value?.authContext;
    if (!context) return;
    clearAccount();
    pendingContext = context;
    status.value = 'signing-out';
    message.value = '';
    const turn = generation;
    try {
      storage?.setItem(logoutPendingKey, context);
      announce();
      const request = new AbortController();
      controller = request;
      await gateway.logout(context, request.signal);
      if (turn !== generation) return;
      // Never clear a newer window's pending logout marker.
      if (readPending() === context) storage?.removeItem(logoutPendingKey);
      pendingContext = null;
      status.value = 'anonymous';
      announce();
    } catch (error) {
      if (turn !== generation) return;
      status.value = 'logout-pending';
      message.value =
        error instanceof ApiError && error.code === 'AUTH_CONTEXT_CHANGED'
          ? '登录状态已变化，未退出其他账号。可以重新进入登录。'
          : '已离开当前账号页面，服务端退出尚未确认。';
    }
  }
  function goToLogin() {
    clearAccount();
    // Keep uncertain logout durable until a new login succeeds; refreshing this form cannot revive the old account.
    try {
      pendingContext = readPending();
      status.value = 'anonymous';
      message.value = '';
    } catch {
      status.value = 'logout-pending';
      message.value = '无法更新本地退出状态，请检查浏览器存储后重试。';
    }
  }
  function changedElsewhere() {
    if (
      status.value === 'unknown' ||
      status.value === 'anonymous' ||
      status.value === 'logout-pending' ||
      status.value === 'signing-out'
    )
      return;
    clearAccount();
    status.value = 'changed';
  }
  async function reenter() {
    clearAccount();
    status.value = 'unknown';
    await restore();
  }
  return {
    status: readonly(status),
    account: readonly(account),
    message: readonly(message),
    isSigningIn: readonly(isSigningIn),
    identity,
    restore,
    login,
    cancelLogin,
    logout,
    goToLogin,
    changedElsewhere,
    reenter,
    dispose: clearAccount,
  };
}
export type Session = ReturnType<typeof createSession>;
export const sessionKey: InjectionKey<Session> = Symbol('session');
export function useSession(): Session {
  const session = inject(sessionKey);
  if (!session) throw new Error('Session is not provided');
  return session;
}
