import { shallowRef } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { expect, test, vi } from 'vite-plus/test';
import { sessionSchema } from '@/api/auth/contracts';
import { createSession } from '@/auth/session';
import { createQueryRuntime } from '@/query/runtime';
import { createDisplayPreferences } from '@/composables/use-display-preferences';
import { createWebMcpRuntime } from '@/composables/webmcp/runtime';
import { createAppRouter } from '@/router';
import type { WebMcpRegisteredTool } from '@/types/webmcp';
import { installWebMcp } from './install';
import * as usersApi from '@/api/users';

test('grants tools by route, aborts in-flight reads on lock and identity change, and gates forced password changes', async () => {
  let account = sessionSchema.parse({
    expiresAt: Date.now() + 60000,
    authContext: 'secret-context',
    user: {
      id: 'user-a',
      username: 'member',
      displayName: 'Member',
      roleName: 'Member',
      permissions: [{ action: 'read', subject: 'Department' }],
    },
  });
  const session = createSession({
    restore: async () => account,
    login: async () => account,
    logout: async () => {},
  });
  const tools = new Map<string, WebMcpRegisteredTool>();
  const webMcp = createWebMcpRuntime({
    registerTool(tool, options) {
      tools.set(tool.name, tool);
      options?.signal.addEventListener('abort', () => tools.delete(tool.name));
    },
  });
  const queryRuntime = createQueryRuntime({ identity: session.identity, notify: vi.fn() });
  const preferences = createDisplayPreferences({
    doc: null,
    storage: null,
    win: null,
    applyLocale: vi.fn(),
  });
  const locked = shallowRef(false);
  const stop = installWebMcp({
    session,
    webMcp,
    preferences,
    queryRuntime,
    locked,
    router: createAppRouter(createMemoryHistory()),
  });
  const tool = (name: string) => tools.get('gvueter_' + name)!;
  try {
    expect(tools.size).toBe(2);
    await session.restore();
    expect(tool('list_departments')).toBeDefined();
    expect(tool('list_users')).toBeUndefined();
    expect((await tool('navigate_to_page').execute({ name: 'users' })).content[0]?.text).toContain(
      'FORBIDDEN',
    );
    expect((await tool('get_app_context').execute({})).content[0]?.text).not.toContain(
      account.authContext,
    );
    account = { ...account, user: { ...account.user, isSuperAdmin: true } };
    await session.restore(true);
    expect(tools.size).toBe(18);
    for (const action of ['lock', 'logout'] as const) {
      let dispatch!: (signal: AbortSignal) => void;
      const started = new Promise<AbortSignal>((resolve) => {
        dispatch = resolve;
      });
      let deliver!: (users: usersApi.UserListResult) => void;
      const pending = new Promise<usersApi.UserListResult>((resolve) => {
        deliver = resolve;
      });
      vi.spyOn(usersApi, 'listUsers').mockImplementationOnce((_query, signal) => {
        dispatch(signal!);
        return pending;
      });
      const previous = tool('list_users');
      const response = previous.execute({});
      const signal = await started;
      if (action === 'lock') locked.value = true;
      else session.changedElsewhere();
      expect(signal.aborted).toBe(true);
      expect(tools.size).toBe(action === 'lock' ? 0 : 2);
      deliver({ records: [], total: 123 });
      expect((await response).content[0]?.text).toContain('TOOL_UNREGISTERED');
      expect((await previous.execute({})).isError).toBe(true);
      locked.value = false;
    }
    account = { ...account, authContext: 'another-context', mustChangePassword: true };
    await session.reenter();
    expect(session.identity.value?.context).toBe('another-context');
    expect(tools.size).toBe(2);
  } finally {
    stop();
    expect(tools.size).toBe(0);
    queryRuntime.dispose();
    preferences.dispose();
    session.dispose();
    vi.restoreAllMocks();
  }
});
