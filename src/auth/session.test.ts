import { afterEach, expect, test, vi } from 'vite-plus/test';
import { createSession, logoutPendingKey, type Session } from './session';
import { sessionSchema, type AccountSession, type SessionGateway } from '../api/auth/contracts';
import { ApiError } from '../http';
import { createQueryRuntime } from '../query/runtime';
import { AxiosError } from 'axios';
import { apiClient, configureApiAuthBridge } from '../api/client';
import { listAuthSessions } from '../api/auth';

test('only the current request context can invalidate a session or refresh its permissions', async () => {
  const mismatch = vi.fn();
  const denied = vi.fn();
  let current = 'first';
  let status = 409;
  let dispatch!: () => void;
  let deliver!: () => void;
  const dispatched = new Promise<void>((resolve) => {
    dispatch = resolve;
  });
  const response = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  configureApiAuthBridge({
    getAuthContext: () => current,
    onAuthContextMismatch: mismatch,
    onAccessDenied: denied,
  });
  const interceptor = apiClient.interceptors.request.use((config) => {
    config.adapter = async () => {
      dispatch();
      await response;
      const code = status === 409 ? 'AUTH_CONTEXT_MISMATCH' : 'FORBIDDEN';
      throw new AxiosError(code, undefined, config, undefined, {
        config,
        status,
        statusText: code,
        headers: {},
        data: { code },
      });
    };
    return config;
  });
  try {
    const previous = listAuthSessions();
    await dispatched;
    current = 'second';
    deliver();
    await expect(previous).rejects.toMatchObject({ status: 409 });
    expect(mismatch).not.toHaveBeenCalled();
    await expect(listAuthSessions()).rejects.toMatchObject({ status: 409 });
    expect(mismatch).toHaveBeenCalledOnce();
    status = 403;
    await expect(listAuthSessions()).rejects.toMatchObject({ status: 403 });
    expect(denied).toHaveBeenCalledOnce();
  } finally {
    apiClient.interceptors.request.eject(interceptor);
    configureApiAuthBridge(null);
  }
});

const sessions: Session[] = [];
afterEach(() => {
  sessions.splice(0).forEach((session) => session.dispose());
  vi.useRealTimers();
});
const credentials = { username: 'demo-user', password: 'demo-only', remember: false };
function account(
  authContext = 'account-a',
  overrides: Partial<AccountSession> = {},
): AccountSession {
  return {
    authContext,
    expiresAt: Date.now() + 60_000,
    mustChangePassword: false,
    user: {
      id: authContext,
      username: authContext,
      displayName: '测试用户',
      email: null,
      roleId: 'role-super-admin',
      roleCode: 'super_admin',
      roleName: '预览账号',
      isSuperAdmin: true,
      permissions: [],
    },
    ...overrides,
  };
}
function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, content: string) => {
      entries.set(key, content);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  };
}
function gateway(overrides: Partial<SessionGateway> = {}): SessionGateway {
  return {
    restore: async () => account(),
    login: async () => account(),
    logout: async () => undefined,
    ...overrides,
  };
}
function create(gateway: SessionGateway, storage = memoryStorage()) {
  const session = createSession(gateway, storage);
  sessions.push(session);
  return session;
}

test.each(['expired', 'changed', 'pending logout', 'background verification'])(
  'a recent login cannot skip verification after %s',
  async (reason) => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const session = create(gateway({ restore: async () => null }), storage);
    await session.restore();
    expect(await session.login(credentials)).toBe(true);
    if (reason === 'expired') vi.advanceTimersByTime(1500);
    if (reason === 'changed') session.changedElsewhere();
    if (reason === 'pending logout') storage.setItem(logoutPendingKey, 'another-context');
    if (reason === 'background verification') await session.restore(true);
    expect(session.consumeEntrySession()).toBe(false);
  },
);

test('concurrent restoration shares one request and never exposes an unknown identity', async () => {
  let resolve!: (account: AccountSession) => void;
  const restore = vi.fn(
    () =>
      new Promise<AccountSession>((accept) => {
        resolve = accept;
      }),
  );
  const session = create(gateway({ restore }));
  const first = session.restore();
  const second = session.restore();
  expect(session.status.value).toBe('restoring');
  expect(session.identity.value).toBeNull();
  expect(restore).toHaveBeenCalledTimes(1);
  resolve(account());
  await Promise.all([first, second]);
  expect(session.status.value).toBe('authenticated');
  expect(session.identity.value?.context).toBe('account-a');
});

test('recovery failures preserve retry semantics instead of treating 5xx as logout', async () => {
  const restore = vi
    .fn()
    .mockRejectedValueOnce(new Error('服务不可用'))
    .mockResolvedValue(account());
  const session = create(gateway({ restore }));
  await session.restore();
  expect(session.status.value).toBe('recovery-error');
  expect(session.identity.value).toBeNull();
  await session.reenter();
  expect(session.status.value).toBe('authenticated');
});

test('unknown logout clears account caches immediately and survives refresh until confirmed', async () => {
  const storage = memoryStorage();
  const logout = vi.fn().mockRejectedValueOnce(new Error('断网')).mockResolvedValue(undefined);
  const api = gateway({ logout });
  const session = create(api, storage);
  await session.restore();
  const runtime = createQueryRuntime({ identity: session.identity, notify: () => undefined });
  runtime.client.setQueryData(['account-a', 'private'], { secret: 'old account' });
  const exiting = session.logout();
  expect(session.identity.value).toBeNull();
  expect(runtime.client.getQueryData(['account-a', 'private'])).toBeUndefined();
  await exiting;
  expect(session.status.value).toBe('logout-pending');
  expect(storage.getItem(logoutPendingKey)).toBe('account-a');
  const restore = vi.fn(api.restore);
  const refreshed = create(gateway({ restore, logout }), storage);
  await refreshed.restore();
  expect(restore).not.toHaveBeenCalled();
  expect(refreshed.status.value).toBe('logout-pending');
  await refreshed.logout();
  expect(logout).toHaveBeenLastCalledWith('account-a', expect.any(AbortSignal));
  expect(refreshed.status.value).toBe('anonymous');
  expect(storage.getItem(logoutPendingKey)).toBeNull();
  runtime.dispose();
});

test('late restoration cannot resurrect an account after leaving for login', async () => {
  let resolve!: (account: AccountSession) => void;
  const session = create(
    gateway({
      restore: () =>
        new Promise((accept) => {
          resolve = accept;
        }),
    }),
  );
  const restoring = session.restore();
  session.goToLogin();
  resolve(account());
  await restoring;
  expect(session.status.value).toBe('anonymous');
  expect(session.account.value).toBeNull();
});

test('cross-window context change requires explicit reentry and never reuses the old account', async () => {
  const restore = vi.fn().mockResolvedValueOnce(account('a')).mockResolvedValue(account('b'));
  const session = create(gateway({ restore }));
  await session.restore();
  await session.restore(true);
  expect(session.status.value).toBe('changed');
  expect(session.identity.value).toBeNull();
  await session.restore();
  expect(session.status.value).toBe('changed');
  await session.reenter();
  expect(session.identity.value?.context).toBe('b');
});

test('logout context mismatch does not claim success or log out a new account', async () => {
  const storage = memoryStorage();
  const session = create(
    gateway({
      logout: async () => {
        throw new ApiError({
          kind: 'http',
          status: 409,
          code: 'AUTH_CONTEXT_CHANGED',
          message: 'changed',
        });
      },
    }),
    storage,
  );
  await session.restore();
  await session.logout();
  expect(session.status.value).toBe('logout-pending');
  expect(session.message.value).toContain('未退出其他账号');
  expect(storage.getItem(logoutPendingKey)).toBe('account-a');
});

test('login failures retain anonymous state, prevent duplicates and allow another attempt', async () => {
  const login = vi
    .fn()
    .mockRejectedValueOnce(new Error('用户名或密码不正确'))
    .mockResolvedValue(account());
  const session = create(gateway({ restore: async () => null, login }));
  await session.restore();
  const first = session.login(credentials);
  expect(await session.login(credentials)).toBe(false);
  await expect(first).rejects.toThrow('用户名或密码不正确');
  expect(session.status.value).toBe('anonymous');
  expect(session.isSigningIn.value).toBe(false);
  expect(await session.login(credentials)).toBe(true);
  expect(login).toHaveBeenCalledTimes(2);
});

test('expired sessions are verified and disappear when the server no longer recognizes them', async () => {
  vi.useFakeTimers();
  const restore = vi
    .fn()
    .mockResolvedValueOnce({ ...account(), expiresAt: Date.now() + 1000 })
    .mockResolvedValue(null);
  const session = create(gateway({ restore }));
  await session.restore();
  await vi.advanceTimersByTimeAsync(1000);
  expect(session.status.value).toBe('anonymous');
  expect(session.identity.value).toBeNull();
});

test('opening login from an uncertain logout retains the refresh barrier until login succeeds', async () => {
  const storage = memoryStorage();
  const api = gateway({
    logout: async () => {
      throw new Error('offline');
    },
    login: async () => account('new-context'),
  });
  const session = create(api, storage);
  await session.restore();
  await session.logout();
  session.goToLogin();
  expect(session.status.value).toBe('anonymous');
  expect(storage.getItem(logoutPendingKey)).toBe('account-a');
  const refreshed = create(api, storage);
  await refreshed.restore();
  expect(refreshed.status.value).toBe('logout-pending');
  await session.login(credentials);
  expect(storage.getItem(logoutPendingKey)).toBeNull();
  expect(session.identity.value?.context).toBe('new-context');
});

test('unwritable storage cannot expose a restored account or send a login request', async () => {
  const storage = {
    ...memoryStorage(),
    setItem() {
      throw new Error('storage blocked');
    },
  };
  const login = vi.fn(async () => account());
  const session = create(gateway({ login }), storage);
  await session.restore();
  expect(session.status.value).toBe('recovery-error');
  expect(session.identity.value).toBeNull();
  session.goToLogin();
  await expect(session.login(credentials)).rejects.toThrow('无法保存本地会话状态');
  expect(login).not.toHaveBeenCalled();
});

// AI modified: malformed responses remain a closed session gate with a user-facing recovery message.
test('response contract failures never expose identity or protocol details', async () => {
  const session = create(
    gateway({
      restore: async () => {
        throw new ApiError({ kind: 'contract', message: '服务器返回了无效 JSON' });
      },
    }),
  );
  await session.restore();
  expect(session.status.value).toBe('recovery-error');
  expect(session.identity.value).toBeNull();
  expect(session.message.value).toBe('登录状态暂时无法确认，请稍后重试。');
});

test('omitting the super-admin flag does not grant administrative access', async () => {
  const payload = account();
  const parsed = sessionSchema.parse({
    ...payload,
    user: { ...payload.user, isSuperAdmin: undefined },
  });
  const session = create(gateway({ restore: async () => parsed }));
  await session.restore();
  expect(session.can({ superAdminOnly: true })).toBe(false);
  expect(session.ability.value.can('manage', 'all')).toBe(false);
});

test.each(['updateProfile', 'changePassword'] as const)(
  '%s cannot restore the previous account after logout or account switch',
  async (operation) => {
    let finish!: (updated: AccountSession) => void;
    const pending = new Promise<AccountSession>((resolve) => {
      finish = resolve;
    });
    const session = create(
      gateway({
        [operation]: () => pending,
        login: async () => account('new-account'),
      }),
    );
    await session.restore();
    const write =
      operation === 'updateProfile'
        ? session.updateProfile({ displayName: 'Old account', email: null })
        : session.changePassword({ currentPassword: 'old', newPassword: 'new' });
    await session.logout();
    if (operation === 'changePassword') await session.login(credentials);
    finish(account());
    await expect(write).rejects.toThrow();
    expect(session.identity.value?.context).toBe(
      operation === 'updateProfile' ? undefined : 'new-account',
    );
  },
);

test('a restore started before saving a profile cannot roll back the saved name', async () => {
  const previous = account();
  const saved = { ...previous, user: { ...previous.user, displayName: '新姓名' } };
  let finishRestore!: (snapshot: AccountSession) => void;
  const pending = new Promise<AccountSession>((resolve) => {
    finishRestore = resolve;
  });
  const session = create(
    gateway({
      restore: vi.fn().mockResolvedValueOnce(previous).mockReturnValueOnce(pending),
      updateProfile: async () => saved,
    }),
  );
  await session.restore();
  const background = session.restore(true);
  await session.updateProfile({ displayName: saved.user.displayName, email: null });
  finishRestore(previous);
  await background;
  expect(session.account.value?.user.displayName).toBe('新姓名');
});

test('concurrent background restore cannot abort changePassword or trigger changed when context rotates', async () => {
  const initial = account('ctx-old');
  const rotated = { ...initial, authContext: 'ctx-new' };
  let finishChange!: (updated: AccountSession) => void;
  const pendingChange = new Promise<AccountSession>((resolve) => {
    finishChange = resolve;
  });
  const restore = vi.fn().mockResolvedValueOnce(initial).mockResolvedValue(rotated);
  const session = create(
    gateway({
      restore,
      changePassword: () => pendingChange,
    }),
  );
  await session.restore();
  const changing = session.changePassword({
    currentPassword: 'old',
    newPassword: 'NewPassword123',
  });
  await session.restore(true);
  expect(restore).toHaveBeenCalledTimes(1);
  expect(session.status.value).toBe('authenticated');
  finishChange(rotated);
  await changing;
  expect(session.status.value).toBe('authenticated');
  expect(session.identity.value?.context).toBe('ctx-new');
});
