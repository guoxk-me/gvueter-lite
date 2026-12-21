import { createClientId } from '@/utils';
import { pickMockCopy, resolveRequestLocale } from '../locale';
import { issueDemoPassword } from '../auth/demo-password';
import { http, HttpResponse } from 'msw/http';
import type { RoleRecord } from '@/api/roles/contracts';
import type { AdminUser } from '@/api/users/contracts';
import { accessSessionServer } from '../auth/mock-store';
import {
  PERMISSION_CATALOG,
  nowIso,
  rolesStore,
  usersStore,
  hasDemoUsername,
  fail,
  parsePermissionList,
  saveDirectory,
} from './state';

// AI modified: every Lite directory endpoint requires a current, password-verified administrator session.
export async function requireSuperAdmin(request: Request) {
  const lang = resolveRequestLocale(request);
  const session = await accessSessionServer((state) => state.session);
  if (!session || session.expiresAt <= Date.now())
    return HttpResponse.json(
      { code: 'UNAUTHORIZED', message: pickMockCopy(lang, '请先登录', 'Please sign in first') },
      { status: 401 },
    );
  if (request.headers.get('X-Auth-Context') !== session.authContext)
    return HttpResponse.json(
      {
        code: 'AUTH_CONTEXT_MISMATCH',
        message: pickMockCopy(lang, '会话已变化', 'Session context has changed'),
      },
      { status: 409 },
    );
  if (session.mustChangePassword || !session.user.isSuperAdmin)
    return fail(403, 'FORBIDDEN', pickMockCopy(lang, '权限不足', 'Insufficient permissions'));
  return session.user;
}

export const usersRolesHandlers = [
  http.get('/api/roles/permissions', async ({ request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    return HttpResponse.json({ data: PERMISSION_CATALOG });
  }),

  http.get('/api/roles', async ({ request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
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

  http.get('/api/roles/:id', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const role = rolesStore.find((item) => item.id === params.id);
    if (!role)
      return fail(404, 'ROLE_NOT_FOUND', pickMockCopy(lang, '角色不存在', 'Role not found'));
    return HttpResponse.json({ data: role });
  }),

  http.post('/api/roles', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const body = (await request.json()) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const permissions = parsePermissionList(body.permissions);
    if (!code || !/^[a-z][a-z0-9_-]{1,63}$/.test(code)) {
      const codeError = pickMockCopy(
        lang,
        '角色编码须以小写字母开头，长度 2-64 位',
        'Role code must start with a lowercase letter and be 2–64 characters',
      );
      return fail(
        400,
        'VALIDATION_FAILED',
        pickMockCopy(lang, '角色参数校验未通过', 'Role validation failed'),
        { code: codeError },
      );
    }
    if (!name) {
      const msg = pickMockCopy(lang, '角色名称不能为空', 'Role name is required');
      return fail(400, 'VALIDATION_FAILED', msg, { name: msg });
    }
    if (rolesStore.some((item) => item.code === code)) {
      const msg = pickMockCopy(lang, '角色编码已存在', 'Role code already exists');
      return fail(409, 'ROLE_CODE_EXISTS', msg, { code: msg });
    }
    const created: RoleRecord = {
      id: `role-${createClientId().slice(0, 8)}`,
      code,
      name,
      description,
      isSystem: false,
      dataScope: 'all',
      permissions,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    rolesStore.push(created);
    await saveDirectory();
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/roles/:id', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = rolesStore.findIndex((item) => item.id === params.id);
    if (index === -1)
      return fail(404, 'ROLE_NOT_FOUND', pickMockCopy(lang, '角色不存在', 'Role not found'));
    const current = rolesStore[index]!;
    if (current.isSystem) {
      return fail(
        403,
        'SYSTEM_ROLE_READONLY',
        pickMockCopy(lang, '系统内置角色不可修改', 'Built-in system roles cannot be modified'),
      );
    }
    const body = (await request.json()) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : current.name;
    if (!name) {
      const msg = pickMockCopy(lang, '角色名称不能为空', 'Role name is required');
      return fail(400, 'VALIDATION_FAILED', msg, { name: msg });
    }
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
    await saveDirectory();
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/roles/:id', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = rolesStore.findIndex((item) => item.id === params.id);
    if (index === -1)
      return fail(404, 'ROLE_NOT_FOUND', pickMockCopy(lang, '角色不存在', 'Role not found'));
    const role = rolesStore[index]!;
    if (role.isSystem) {
      return fail(
        403,
        'SYSTEM_ROLE_READONLY',
        pickMockCopy(lang, '系统内置角色不可删除', 'Built-in system roles cannot be deleted'),
      );
    }
    if (usersStore.some((user) => user.roleId === role.id)) {
      return fail(
        409,
        'ROLE_IN_USE',
        pickMockCopy(
          lang,
          '该角色下仍有用户，无法删除',
          'Cannot delete a role that still has assigned users',
        ),
      );
    }
    rolesStore.splice(index, 1);
    await saveDirectory();
    return HttpResponse.json({ data: { deleted: true } });
  }),

  http.get('/api/users', async ({ request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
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

  http.get('/api/users/:id', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const user = usersStore.find((item) => item.id === params.id);
    if (!user)
      return fail(404, 'USER_NOT_FOUND', pickMockCopy(lang, '用户不存在', 'User not found'));
    return HttpResponse.json({ data: user });
  }),

  http.post('/api/users', async ({ request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const body = (await request.json()) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!username || !displayName) {
      return fail(
        400,
        'VALIDATION_FAILED',
        pickMockCopy(lang, '用户名与姓名不能为空', 'Username and display name are required'),
      );
    }
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
    const roleId = typeof body.roleId === 'string' ? body.roleId.trim() : '';
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    const { temporaryPassword, tempPasswordExpiresAt, verifier } = await issueDemoPassword();
    if (hasDemoUsername(username)) {
      const msg = pickMockCopy(lang, '用户名已存在', 'Username already exists');
      return fail(409, 'USERNAME_EXISTS', msg, { username: msg });
    }
    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) {
      const msg = pickMockCopy(lang, '所选角色不存在', 'Selected role does not exist');
      return fail(400, 'ROLE_NOT_FOUND', msg, { roleId: msg });
    }

    const user: AdminUser = {
      departmentId: null,
      departmentName: null,
      id: `user-${createClientId().slice(0, 8)}`,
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
    await saveDirectory(new Map([[username, verifier]]));
    return HttpResponse.json({ data: { user, temporaryPassword } }, { status: 201 });
  }),

  http.patch('/api/users/:id', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1)
      return fail(404, 'USER_NOT_FOUND', pickMockCopy(lang, '用户不存在', 'User not found'));
    const current = usersStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : current.displayName;
    if (!displayName) {
      const msg = pickMockCopy(lang, '姓名不能为空', 'Display name is required');
      return fail(400, 'VALIDATION_FAILED', msg, { displayName: msg });
    }
    const email =
      body.email === undefined
        ? current.email
        : typeof body.email === 'string' && body.email.trim()
          ? body.email.trim()
          : null;
    const roleId = typeof body.roleId === 'string' ? body.roleId.trim() : current.roleId;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;

    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) {
      const msg = pickMockCopy(lang, '所选角色不存在', 'Selected role does not exist');
      return fail(400, 'ROLE_NOT_FOUND', msg, { roleId: msg });
    }

    const activeSuperAdmins = usersStore.filter((u) => u.isSuperAdmin && u.enabled);
    if (
      current.isSuperAdmin &&
      current.enabled &&
      (role.code !== 'super_admin' || !enabled) &&
      activeSuperAdmins.length <= 1
    ) {
      return fail(
        409,
        'LAST_SUPER_ADMIN',
        pickMockCopy(
          lang,
          '系统至少需要保留一名启用中的超级管理员',
          'At least one active super administrator must remain enabled',
        ),
      );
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
    await saveDirectory();
    return HttpResponse.json({ data: updated });
  }),

  http.post('/api/users/:id/reset-password', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    // AI modified: match the administrative reset boundary for the active administrator.
    if (params.id === caller.id)
      return fail(
        409,
        'SELF_MODIFICATION_FORBIDDEN',
        pickMockCopy(
          lang,
          '请在个人中心修改自己的密码',
          'Please change your own password from your profile',
        ),
      );
    const { temporaryPassword, tempPasswordExpiresAt, verifier } = await issueDemoPassword();
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1)
      return fail(404, 'USER_NOT_FOUND', pickMockCopy(lang, '用户不存在', 'User not found'));
    usersStore[index] = {
      ...usersStore[index]!,
      mustChangePassword: true,
      tempPasswordExpiresAt,
      updatedAt: nowIso(),
    };
    await saveDirectory(new Map([[usersStore[index]!.username, verifier]]));
    return HttpResponse.json({
      data: {
        userId: usersStore[index]!.id,
        temporaryPassword,
        tempPasswordExpiresAt,
      },
    });
  }),

  http.delete('/api/users/:id', async ({ params, request }) => {
    const lang = resolveRequestLocale(request);
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1)
      return fail(404, 'USER_NOT_FOUND', pickMockCopy(lang, '用户不存在', 'User not found'));
    const target = usersStore[index]!;
    if (target.id === caller.id) {
      return fail(
        409,
        'CANNOT_DELETE_SELF',
        pickMockCopy(lang, '不能删除当前登录账号', 'Cannot delete the currently signed-in account'),
      );
    }
    const activeSuperAdmins = usersStore.filter((u) => u.isSuperAdmin && u.enabled);
    if (target.isSuperAdmin && target.enabled && activeSuperAdmins.length <= 1) {
      return fail(
        409,
        'LAST_SUPER_ADMIN',
        pickMockCopy(
          lang,
          '系统至少需要保留一名启用中的超级管理员',
          'At least one active super administrator must remain enabled',
        ),
      );
    }
    usersStore.splice(index, 1);
    await saveDirectory(new Map([[target.username, null]]));
    return HttpResponse.json({ data: { deleted: true } });
  }),
];
