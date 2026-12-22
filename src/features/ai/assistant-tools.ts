import { inject, onScopeDispose } from 'vue';
import { useRouter } from 'vue-router';
import { z } from 'zod';
import { getRole, listRoles } from '@/api/roles';
import { listUsers } from '@/api/users';
import { useSession } from '@/auth/session';
import { createToolRegistry, type ToolRegistry } from '@/composables/agent-tools/registry';
import { pageRoutes } from '@/router/page-meta';
import { registerHistoryTools } from './history-tools';
import { userRequestKey } from './user-workspace';

const page = z.int().min(1).max(10000).default(1);
const keyword = z.string().trim().max(100).optional();
const roleId = z.string().min(1).max(100);
const filters = { keyword, roleId: roleId.optional(), enabledOnly: z.boolean().default(false) };
const userDraft = z.strictObject({
  username: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/),
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[^\r\n]+$/),
  roleId,
  roleName: z.string().trim().min(1).max(100),
});

// AI modified: a model can only suggest an ordinary role. Revalidate before preview and handoff.
async function verifyDraft(input: z.output<typeof userDraft>, signal: AbortSignal) {
  const [role, users] = await Promise.all([
    getRole(input.roleId, signal),
    listUsers({ keyword: input.username, pageSize: 100 }, signal),
  ]);
  signal.throwIfAborted();
  // AI modified: editing the username is actionable, retrying the same duplicate is not.
  if (users.records.some((user) => user.username.toLowerCase() === input.username.toLowerCase()))
    throw new Error('DUPLICATE_USERNAME');
  if (role.isSystem || role.name !== input.roleName || users.total > users.records.length)
    throw new Error('DRAFT_UNAVAILABLE');
}

type ModuleInstaller = (registry: ToolRegistry, canOpen: (pageName: string) => boolean) => void;
// Generated modules live in this lazy chunk and must register their own explicit projections.
const installers = import.meta.glob<ModuleInstaller>('./generated/*.ts', {
  eager: true,
  import: 'default',
});

export function useAssistantTools() {
  const registry = createToolRegistry();
  const session = useSession();
  const router = useRouter();
  const request = inject(userRequestKey);
  const lifetime = new AbortController();
  onScopeDispose(() => lifetime.abort());
  const canOpen = (name: string) =>
    pageRoutes.some((route) => route.name === name && session.can(route.meta.permission));
  const canUseDirectory = () => canOpen('users') && canOpen('roles');

  async function navigate(name: string, signal: AbortSignal) {
    signal.throwIfAborted();
    if (!canOpen(name)) throw new Error('TOOL_UNAVAILABLE');
    if (router.currentRoute.value.name !== name) await router.push({ name });
    signal.throwIfAborted();
    if (router.currentRoute.value.name !== name || !canOpen(name))
      throw new Error('NAVIGATION_BLOCKED');
  }

  registerHistoryTools(registry);
  registry.register({
    name: 'gvueter_navigate_to_page',
    risk: 'ui',
    description:
      'Open an authorized page by route name: ' +
      pageRoutes
        .filter((route) => canOpen(route.name))
        .map((route) => route.name)
        .join(', '),
    inputSchema: z.strictObject({ name: z.string().min(1).max(64) }),
    async execute({ name }, { signal }) {
      await navigate(name, signal);
      return { page: name };
    },
  });
  registry.register({
    name: 'gvueter_list_roles',
    canUse: canUseDirectory,
    description:
      'Find roles by name or code. Use the exact returned id and name for account drafts. System roles are not eligible.',
    inputSchema: z.strictObject({ keyword, page }),
    async execute(query, { signal }) {
      const { records, total } = await listRoles({ ...query, pageSize: 20 }, signal);
      return {
        total,
        records: records.map(({ id, code, name, isSystem }) => ({ id, code, name, isSystem })),
      };
    },
  });
  registry.register({
    name: 'gvueter_list_users',
    canUse: canUseDirectory,
    description:
      'Find users by username, display name, role ID or active status. Check exact usernames and role IDs before preparing a draft.',
    inputSchema: z.strictObject({ ...filters, page }),
    async execute(query, { signal }) {
      const { records, total } = await listUsers({ ...query, pageSize: 20 }, signal);
      return {
        total,
        records: records.map(({ id, username, displayName, roleId, roleName, enabled }) => ({
          id,
          username,
          displayName,
          roleId,
          roleName,
          enabled,
        })),
      };
    },
  });
  registry.register({
    name: 'gvueter_filter_users',
    risk: 'ui',
    canUse: canUseDirectory,
    description:
      'Open the Users page and apply filters. Look up role IDs first. Does not modify accounts.',
    inputSchema: z.strictObject(filters),
    async execute({ keyword, roleId, enabledOnly }, { signal }) {
      if (!request) throw new Error('TOOL_UNAVAILABLE');
      await navigate('users', signal);
      request.value = {
        kind: 'filter',
        search: { keyword: keyword ?? '', roleId: roleId ?? null, enabledOnly },
      };
      return { page: 'users', enabledOnly, roleId };
    },
  });
  registry.register({
    name: 'gvueter_prepare_user',
    risk: 'write',
    canUse: canUseDirectory,
    description:
      'Prepare ONE new account draft after approval. Look up the role and check username first. Never creates an account or changes permissions. The user must open the form and save manually.',
    inputSchema: userDraft,
    async preview(input, signal) {
      await verifyDraft(input, signal);
      return input.displayName + ' (' + input.username + ') · ' + input.roleName;
    },
    async execute(input, { signal }) {
      await verifyDraft(input, signal);
      return { draftReady: true, created: false, manualSaveRequired: true };
    },
  });
  for (const install of Object.values(installers)) install(registry, canOpen);

  async function openUserDraft(args: unknown) {
    if (!request || !canUseDirectory()) throw new Error('TOOL_UNAVAILABLE');
    const draft = userDraft.parse(args);
    await verifyDraft(draft, lifetime.signal);
    await navigate('users', lifetime.signal);
    request.value = { kind: 'draft', draft };
  }
  return { registry, openUserDraft };
}
