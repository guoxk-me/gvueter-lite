// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, inject, readonly, shallowRef, type InjectionKey } from 'vue';

import type {
  AccountSession,
  ChangePasswordInput,
  LoginCredentials,
  SessionGateway,
  UpdateProfileInput,
} from '../api/auth/contracts';
import { ApiError } from '../http';
import { t } from '../locales';
import { createClientId } from '../utils';
import { createAppAbility } from './ability';
import { hasRoutePermission, type RoutePermission } from './permissions';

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
    throw new Error(t('auth.session.loginUnavailable'));
  },
  async logout() {
    throw new Error(t('auth.session.logoutUnavailable'));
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
  let entrySession: { context: string; deadline: number } | undefined;

  // AI modified: only the immediate entry navigation may reuse a credential response.
  function rememberEntrySession(session: AccountSession) {
    entrySession = {
      context: session.authContext,
      deadline: Math.min(Date.now() + 1500, session.expiresAt),
    };
  }

  function consumeEntrySession() {
    const entry = entrySession;
    entrySession = undefined;
    if (!entry || entry.deadline <= Date.now() || entry.context !== identity.value?.context)
      return false;
    try {
      return !readPending();
    } catch {
      return false;
    }
  }

  let pendingContext: string | null = null;
  let controller: AbortController | undefined;
  let restoration: Promise<void> | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let isChangingPassword = false;

  let accountRequests = new AbortController();
  function clearAccount() {
    entrySession = undefined;
    accountRequests.abort();
    accountRequests = new AbortController();
    generation++;
    controller?.abort();
    restoration = undefined;
    isChangingPassword = false;
    clearTimeout(expiryTimer);
    account.value = null;
    isSigningIn.value = false;
  }
  function announce() {
    // Notifications invalidate other windows; they never carry identity or prove authentication.
    try {
      storage?.setItem(sessionEventKey, createClientId());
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
      throw new Error(t('auth.session.storageWriteFailed'));
    }
  }
  function accept(session: AccountSession, options?: { rememberEntry?: boolean }) {
    if (session.expiresAt <= Date.now()) throw new Error(t('auth.session.expired'));
    checkSessionStorage();
    if (options?.rememberEntry) rememberEntrySession(session);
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
    if (isSigningIn.value || isChangingPassword) return;
    if (restoration) return restoration;
    if (['signing-out', 'logout-pending', 'changed'].includes(status.value)) return;
    if (!force && status.value !== 'unknown') return;
    entrySession = undefined;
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
      message.value = t('auth.session.storageReadFailed');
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
        if (request.signal.aborted || turn !== generation) return;
        if (previous && session && previous.authContext !== session.authContext) {
          clearAccount();
          status.value = 'changed';
        } else if (session) accept(session);
        else {
          clearAccount();
          status.value = 'anonymous';
        }
      } catch (error) {
        if (request.signal.aborted || turn !== generation) return;
        clearAccount();
        status.value = 'recovery-error';
        // AI modified: keep response-contract diagnostics out of the recovery screen while preserving the closed gate.
        message.value =
          error instanceof ApiError && error.kind === 'contract'
            ? t('auth.session.contractMismatch')
            : error instanceof Error
              ? error.message
              : t('auth.session.restoreFailed');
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
      // A deliberate new login resolves this window's pending exit only after the new session is accepted.
      const priorPending = pendingContext;
      accept(session, { rememberEntry: true });
      if (priorPending && readPending() === priorPending) storage?.removeItem(logoutPendingKey);
      pendingContext = null;
      announce();
      return true;
    } catch (error) {
      if (turn !== generation) return false;
      message.value = error instanceof Error ? error.message : t('auth.session.loginFailed');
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
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        error.code !== 'AUTH_CONTEXT_CHANGED' &&
        error.code !== 'AUTH_CONTEXT_MISMATCH'
      ) {
        if (readPending() === context) storage?.removeItem(logoutPendingKey);
        pendingContext = null;
        status.value = 'anonymous';
        announce();
        return;
      }
      status.value = 'logout-pending';
      message.value =
        error instanceof ApiError &&
        (error.code === 'AUTH_CONTEXT_CHANGED' || error.code === 'AUTH_CONTEXT_MISMATCH')
          ? t('auth.session.contextChanged')
          : t('auth.session.logoutUnconfirmed');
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
      message.value = t('auth.session.logoutStorageFailed');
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
  function acceptAccountUpdate(
    updated: AccountSession,
    current: AccountSession,
    turn: number,
    options?: { rememberEntry?: boolean },
  ) {
    // A write started before logout or an account switch cannot establish a session.
    if (
      turn !== generation ||
      identity.value?.context !== current.authContext ||
      updated.user.id !== current.user.id
    ) {
      throw new Error(t('auth.session.contextChanged'));
    }
    // AI modified: a restore started before this write can return an older account snapshot.
    if (restoration) {
      controller?.abort();
      restoration = undefined;
    }
    accept(updated, options);
  }
  async function changePassword(input: ChangePasswordInput): Promise<AccountSession> {
    if (isChangingPassword) {
      throw new Error(t('auth.changePassword.submitting'));
    }
    const current = account.value;
    if (!current || status.value !== 'authenticated') {
      throw new Error(t('auth.session.expired'));
    }
    if (!gateway.changePassword) {
      throw new Error(t('auth.session.loginUnavailable'));
    }
    const turn = generation;
    // AI modified: pause background restores while password change may rotate authContext on the server.
    if (restoration) {
      controller?.abort();
      restoration = undefined;
    }
    isChangingPassword = true;
    try {
      const updated = await gateway.changePassword(
        current.authContext,
        input,
        accountRequests.signal,
      );
      acceptAccountUpdate(updated, current, turn, { rememberEntry: true });
      announce();
      return updated;
    } finally {
      if (turn === generation) isChangingPassword = false;
    }
  }
  async function updateProfile(input: UpdateProfileInput): Promise<AccountSession> {
    const current = account.value;
    if (!current || status.value !== 'authenticated') {
      throw new Error(t('auth.session.expired'));
    }
    if (!gateway.updateProfile) {
      throw new Error(t('auth.session.loginUnavailable'));
    }
    const turn = generation;
    const updated = await gateway.updateProfile(current.authContext, input, accountRequests.signal);
    acceptAccountUpdate(updated, current, turn);
    return updated;
  }
  const ability = computed(() => createAppAbility(account.value));
  function can(requirement?: RoutePermission): boolean {
    return hasRoutePermission(account.value, requirement, ability.value);
  }
  return {
    status: readonly(status),
    account: readonly(account),
    ability,
    message: readonly(message),
    isSigningIn: readonly(isSigningIn),
    identity,
    can,
    consumeEntrySession,
    restore,
    login,
    cancelLogin,
    logout,
    changePassword,
    updateProfile,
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
