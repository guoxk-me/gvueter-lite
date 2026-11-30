import { http, HttpResponse } from 'msw/http';
import type { AuditLogRecord } from '@/api/audit-logs/contracts';
import type { PermissionCatalogItem, RoleRecord } from '@/api/roles/contracts';
import type { AdminSession } from '@/api/sessions/contracts';
import type { AdminUser } from '@/api/users/contracts';

const PERMISSION_CATALOG: readonly PermissionCatalogItem[] = [
  {
    key: 'read:Components',
    action: 'read',
    subject: 'Components',
    label: '访问组件中心',
    group: '组件中心',
  },
];

const nowIso = () => new Date().toISOString();

const sessionsStore: AdminSession[] = [
  {
    id: 'session-current',
    userId: 'admin',
    username: 'admin',
    displayName: '系统管理员',
    roleName: '超级管理员',
    isSuperAdmin: true,
    remember: false,
    current: true,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0',
    ipAddress: '127.0.0.1',
    lastActiveAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    idleExpiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
  {
    id: 'session-mobile',
    userId: 'admin',
    username: 'admin',
    displayName: '系统管理员',
    roleName: '超级管理员',
    isSuperAdmin: true,
    remember: true,
    current: false,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1',
    ipAddress: '192.168.1.24',
    lastActiveAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    idleExpiresAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 29 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'session-operator-desktop',
    userId: 'demo-operator',
    username: 'lin.wei',
    displayName: '林微',
    roleName: '业务专员',
    isSuperAdmin: false,
    remember: false,
    current: false,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0.0.0',
    ipAddress: '10.12.8.42',
    lastActiveAt: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    idleExpiresAt: new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
  },
];

const rolesStore: RoleRecord[] = [
  {
    id: 'role-super-admin',
    code: 'super_admin',
    name: '超级管理员',
    description: '系统内置超级管理员，拥有全部权限。',
    isSystem: true,
    permissions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-operator',
    code: 'operator',
    name: '业务专员',
    description: '可查看并使用组件中心示例。',
    isSystem: false,
    permissions: [{ action: 'read', subject: 'Components' }],
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'role-viewer',
    code: 'viewer',
    name: '只读访客',
    description: '仅允许访问首页与组件中心。',
    isSystem: false,
    permissions: [{ action: 'read', subject: 'Components' }],
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  },
];

const usersStore: AdminUser[] = [
  {
    id: 'admin',
    username: 'admin',
    displayName: '系统管理员',
    email: 'admin@example.com',
    roleId: 'role-super-admin',
    roleCode: 'super_admin',
    roleName: '超级管理员',
    isSuperAdmin: true,
    enabled: true,
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-operator',
    username: 'lin.wei',
    displayName: '林微',
    email: 'lin.wei@example.com',
    roleId: 'role-operator',
    roleCode: 'operator',
    roleName: '业务专员',
    isSuperAdmin: false,
    enabled: true,
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
    createdAt: '2026-01-05T08:30:00.000Z',
    updatedAt: '2026-01-05T08:30:00.000Z',
  },
  {
    id: 'demo-viewer',
    username: 'chen.mo',
    displayName: '陈默',
    email: 'chen.mo@example.com',
    roleId: 'role-viewer',
    roleCode: 'viewer',
    roleName: '只读访客',
    isSuperAdmin: false,
    enabled: false,
    mustChangePassword: true,
    tempPasswordExpiresAt: '2026-12-31T23:59:59.000Z',
    createdAt: '2026-01-08T10:15:00.000Z',
    updatedAt: '2026-01-08T10:15:00.000Z',
  },
];

function fail(status: number, code: string, message: string, fieldErrors?: Record<string, string>) {
  return HttpResponse.json(
    { code, message, fieldErrors, requestId: crypto.randomUUID() },
    { status },
  );
}

function parsePermissionList(raw: unknown): Array<{ action: string; subject: string }> {
  if (!Array.isArray(raw)) return [];
  const list: Array<{ action: string; subject: string }> = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.includes(':')) {
      const [action, subject] = item.split(':');
      if (action && subject) list.push({ action, subject });
    } else if (
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Record<string, unknown>).action === 'string' &&
      typeof (item as Record<string, unknown>).subject === 'string'
    ) {
      list.push({
        action: String((item as Record<string, unknown>).action),
        subject: String((item as Record<string, unknown>).subject),
      });
    }
  }
  return list;
}

function generateTempPassword(): string {
  return `Tmp${Math.random().toString(36).slice(2, 8)}9A`;
}

const auditLogsStore: AuditLogRecord[] = [
  {
    id: 'audit-1',
    actorUserId: 'admin',
    actorUsername: 'admin',
    actorDisplayName: '系统管理员',
    action: 'auth.login',
    targetType: 'session',
    targetId: 'session-current',
    targetLabel: 'admin',
    status: 'success',
    ipAddress: '127.0.0.1',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0',
    detail: { remember: false },
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  },
  {
    id: 'audit-2',
    actorUserId: 'admin',
    actorUsername: 'admin',
    actorDisplayName: '系统管理员',
    action: 'admin.user_created',
    targetType: 'user',
    targetId: 'demo-operator',
    targetLabel: '林微 (lin.wei)',
    status: 'success',
    ipAddress: '127.0.0.1',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0',
    detail: { roleCode: 'operator', enabled: true },
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
  {
    id: 'audit-3',
    actorUserId: null,
    actorUsername: 'unknown.guest',
    actorDisplayName: '',
    action: 'auth.login',
    targetType: 'session',
    targetId: null,
    targetLabel: 'unknown.guest',
    status: 'failure',
    ipAddress: '203.0.113.18',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/132.0',
    detail: { reason: 'INVALID_CREDENTIALS' },
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
];

export const identityHandlers = [
  http.get('/api/audit-logs', ({ request }) => {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const action = url.searchParams.get('action')?.trim() ?? '';
    const status = url.searchParams.get('status')?.trim() ?? '';
    const dateFrom = url.searchParams.get('dateFrom');
    const dateTo = url.searchParams.get('dateTo');
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    );
    const filtered = auditLogsStore.filter((item) => {
      if (action && item.action !== action) return false;
      if (status && item.status !== status) return false;
      if (dateFrom && new Date(item.createdAt).getTime() < new Date(dateFrom).getTime())
        return false;
      if (dateTo && new Date(item.createdAt).getTime() > new Date(dateTo).getTime()) return false;
      if (keyword) {
        const hay =
          `${item.actorUsername} ${item.actorDisplayName} ${item.targetLabel} ${item.ipAddress}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),
  http.get('/api/auth/sessions', () => {
    const own = sessionsStore.filter((item) => item.userId === 'admin');
    return HttpResponse.json({ data: { records: own, total: own.length } });
  }),

  http.delete('/api/auth/sessions/others', () => {
    let revokedCount = 0;
    for (let i = sessionsStore.length - 1; i >= 0; i--) {
      if (sessionsStore[i]!.userId === 'admin' && !sessionsStore[i]!.current) {
        sessionsStore.splice(i, 1);
        revokedCount++;
      }
    }
    return HttpResponse.json({ data: { revokedCount } });
  }),

  http.delete('/api/auth/sessions', () => {
    let revokedCount = 0;
    for (let i = sessionsStore.length - 1; i >= 0; i--) {
      if (sessionsStore[i]!.userId === 'admin') {
        sessionsStore.splice(i, 1);
        revokedCount++;
      }
    }
    return HttpResponse.json({ data: { revokedCount } });
  }),

  http.delete('/api/auth/sessions/:id', ({ params }) => {
    const index = sessionsStore.findIndex(
      (item) => item.id === params.id && item.userId === 'admin',
    );
    if (index === -1) return fail(404, 'SESSION_NOT_FOUND', '会话不存在');
    sessionsStore.splice(index, 1);
    return HttpResponse.json({ data: { revoked: true } });
  }),

  http.get('/api/sessions', ({ request }) => {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    );
    const filtered = keyword
      ? sessionsStore.filter((item) =>
          `${item.username} ${item.displayName} ${item.roleName} ${item.ipAddress} ${item.userAgent}`
            .toLowerCase()
            .includes(keyword),
        )
      : sessionsStore;
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.delete('/api/sessions/:id', ({ params }) => {
    const index = sessionsStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'SESSION_NOT_FOUND', '会话不存在或已失效');
    sessionsStore.splice(index, 1);
    return HttpResponse.json({ data: { revoked: true } });
  }),

  http.get('/api/roles/permissions', () => HttpResponse.json({ data: PERMISSION_CATALOG })),

  http.get('/api/roles', ({ request }) => {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    );
    const filtered = keyword
      ? rolesStore.filter(
          (role) =>
            role.name.toLowerCase().includes(keyword) ||
            role.code.toLowerCase().includes(keyword) ||
            role.description.toLowerCase().includes(keyword),
        )
      : rolesStore;
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.get('/api/roles/:id', ({ params }) => {
    const role = rolesStore.find((item) => item.id === params.id);
    if (!role) return fail(404, 'ROLE_NOT_FOUND', '角色不存在');
    return HttpResponse.json({ data: role });
  }),

  http.post('/api/roles', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const permissions = parsePermissionList(body.permissions);
    if (!code || !/^[a-z][a-z0-9_-]{1,63}$/.test(code)) {
      return fail(400, 'VALIDATION_FAILED', '角色参数校验未通过', {
        code: '角色编码须以小写字母开头，长度 2-64 位',
      });
    }
    if (rolesStore.some((item) => item.code === code)) {
      return fail(409, 'ROLE_CODE_EXISTS', '角色编码已存在', { code: '角色编码已存在' });
    }
    const created: RoleRecord = {
      id: `role-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name,
      description,
      isSystem: false,
      permissions,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    rolesStore.push(created);
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/roles/:id', async ({ params, request }) => {
    const index = rolesStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'ROLE_NOT_FOUND', '角色不存在');
    const current = rolesStore[index]!;
    if (current.isSystem) {
      return fail(403, 'SYSTEM_ROLE_READONLY', '系统内置角色不可修改');
    }
    const body = (await request.json()) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : current.name;
    const description =
      typeof body.description === 'string' ? body.description.trim() : current.description;
    const permissions = parsePermissionList(body.permissions);
    const updated: RoleRecord = {
      ...current,
      name,
      description,
      permissions,
      updatedAt: nowIso(),
    };
    rolesStore[index] = updated;
    for (let i = 0; i < usersStore.length; i++) {
      if (usersStore[i]!.roleId === updated.id) {
        usersStore[i] = { ...usersStore[i]!, roleName: updated.name };
      }
    }
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/roles/:id', ({ params }) => {
    const index = rolesStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'ROLE_NOT_FOUND', '角色不存在');
    const role = rolesStore[index]!;
    if (role.isSystem) {
      return fail(403, 'SYSTEM_ROLE_READONLY', '系统内置角色不可删除');
    }
    if (usersStore.some((user) => user.roleId === role.id)) {
      return fail(409, 'ROLE_IN_USE', '该角色下仍有用户，无法删除');
    }
    rolesStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),

  http.get('/api/users', ({ request }) => {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const enabledOnly =
      url.searchParams.get('enabledOnly') === 'true' || url.searchParams.get('enabledOnly') === '1';
    const roleId = url.searchParams.get('roleId')?.trim() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    );
    const filtered = usersStore.filter((user) => {
      if (enabledOnly && !user.enabled) return false;
      if (roleId && user.roleId !== roleId) return false;
      if (keyword) {
        const hay = `${user.username} ${user.displayName} ${user.email ?? ''}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.get('/api/users/:id', ({ params }) => {
    const user = usersStore.find((item) => item.id === params.id);
    if (!user) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    return HttpResponse.json({ data: user });
  }),

  http.post('/api/users', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
    const roleId = typeof body.roleId === 'string' ? body.roleId.trim() : '';
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    if (usersStore.some((item) => item.username.toLowerCase() === username.toLowerCase())) {
      return fail(409, 'USERNAME_EXISTS', '用户名已存在', { username: '用户名已存在' });
    }
    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) return fail(400, 'ROLE_NOT_FOUND', '所选角色不存在', { roleId: '所选角色不存在' });

    const tempPasswordExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const user: AdminUser = {
      id: `user-${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName,
      email,
      roleId: role.id,
      roleCode: role.code,
      roleName: role.name,
      isSuperAdmin: role.code === 'super_admin',
      enabled,
      mustChangePassword: true,
      tempPasswordExpiresAt,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    usersStore.unshift(user);
    return HttpResponse.json(
      { data: { user, temporaryPassword: generateTempPassword() } },
      { status: 201 },
    );
  }),

  http.patch('/api/users/:id', async ({ params, request }) => {
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    const current = usersStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : current.displayName;
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
    const roleId = typeof body.roleId === 'string' ? body.roleId.trim() : current.roleId;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;

    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) return fail(400, 'ROLE_NOT_FOUND', '所选角色不存在', { roleId: '所选角色不存在' });

    const activeSuperAdmins = usersStore.filter((u) => u.isSuperAdmin && u.enabled);
    if (
      current.isSuperAdmin &&
      current.enabled &&
      (role.code !== 'super_admin' || !enabled) &&
      activeSuperAdmins.length <= 1
    ) {
      return fail(409, 'LAST_SUPER_ADMIN', '系统至少需要保留一名启用中的超级管理员');
    }

    const updated: AdminUser = {
      ...current,
      displayName,
      email,
      roleId: role.id,
      roleCode: role.code,
      roleName: role.name,
      isSuperAdmin: role.code === 'super_admin',
      enabled,
      updatedAt: nowIso(),
    };
    usersStore[index] = updated;
    return HttpResponse.json({ data: updated });
  }),

  http.post('/api/users/:id/reset-password', ({ params }) => {
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    const tempPasswordExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    usersStore[index] = {
      ...usersStore[index]!,
      mustChangePassword: true,
      tempPasswordExpiresAt,
      updatedAt: nowIso(),
    };
    return HttpResponse.json({
      data: {
        userId: usersStore[index]!.id,
        temporaryPassword: generateTempPassword(),
        tempPasswordExpiresAt,
      },
    });
  }),

  http.delete('/api/users/:id', ({ params }) => {
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    const target = usersStore[index]!;
    if (target.id === 'admin') {
      return fail(409, 'CANNOT_DELETE_SELF', '不能删除当前登录账号');
    }
    const activeSuperAdmins = usersStore.filter((u) => u.isSuperAdmin && u.enabled);
    if (target.isSuperAdmin && target.enabled && activeSuperAdmins.length <= 1) {
      return fail(409, 'LAST_SUPER_ADMIN', '系统至少需要保留一名启用中的超级管理员');
    }
    usersStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),
];
