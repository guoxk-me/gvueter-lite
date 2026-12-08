import { issueDemoPassword } from '../auth/demo-password';
import { http, HttpResponse } from 'msw/http';
import type { RoleRecord } from '@/api/roles/contracts';
import type { AdminUser } from '@/api/users/contracts';
import { checkMockSession } from './settings';
import {
  PERMISSION_CATALOG,
  nowIso,
  departmentsStore,
  getMockDepartmentSubtreeIds,
  rolesStore,
  usersStore,
  hasDemoUsername,
  fail,
  parsePermissionList,
  mockBatch,
  saveDirectory,
  roleScopeEdit,
} from './state';

async function requireSuperAdmin(request: Request) {
  const caller = await checkMockSession(request);
  if (caller instanceof Response) return caller;
  if (!caller.isSuperAdmin) return fail(403, 'FORBIDDEN', '权限不足');
  return caller;
}

export const usersRolesHandlers = [
  http.post('/api/users/import', ({ request }) => mockBatch(request)),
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
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const role = rolesStore.find((item) => item.id === params.id);
    if (!role) return fail(404, 'ROLE_NOT_FOUND', '角色不存在');
    return HttpResponse.json({ data: role });
  }),

  http.post('/api/roles', async ({ request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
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
    if (!name) {
      return fail(400, 'VALIDATION_FAILED', '角色名称不能为空', { name: '角色名称不能为空' });
    }
    if (rolesStore.some((item) => item.code === code)) {
      return fail(409, 'ROLE_CODE_EXISTS', '角色编码已存在', { code: '角色编码已存在' });
    }
    const roleScope = roleScopeEdit(body);
    if (!roleScope) return fail(400, 'VALIDATION_FAILED', '请选择有效数据范围和部门');
    const created: RoleRecord = {
      id: `role-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name,
      description,
      isSystem: false,
      ...roleScope,
      permissions,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    rolesStore.push(created);
    await saveDirectory();
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/roles/:id', async ({ params, request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = rolesStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'ROLE_NOT_FOUND', '角色不存在');
    const current = rolesStore[index]!;
    if (current.isSystem) {
      return fail(403, 'SYSTEM_ROLE_READONLY', '系统内置角色不可修改');
    }
    const body = (await request.json()) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : current.name;
    if (!name) {
      return fail(400, 'VALIDATION_FAILED', '角色名称不能为空', { name: '角色名称不能为空' });
    }
    const description =
      typeof body.description === 'string' ? body.description.trim() : current.description;
    const permissions = parsePermissionList(body.permissions);
    const roleScope = roleScopeEdit(body);
    if (!roleScope) return fail(400, 'VALIDATION_FAILED', '请选择有效数据范围和部门');
    const updated: RoleRecord = {
      ...current,
      ...roleScope,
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
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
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
    const departmentId = url.searchParams.get('departmentId')?.trim() ?? '';
    const deptSubtree = departmentId ? getMockDepartmentSubtreeIds([departmentId]) : null;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    );
    const filtered = usersStore.filter((user) => {
      if (enabledOnly && !user.enabled) return false;
      if (roleId && user.roleId !== roleId) return false;
      if (deptSubtree && (!user.departmentId || !deptSubtree.has(user.departmentId))) return false;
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
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const user = usersStore.find((item) => item.id === params.id);
    if (!user) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    return HttpResponse.json({ data: user });
  }),

  http.post('/api/users', async ({ request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const body = (await request.json()) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!username || !displayName) {
      return fail(400, 'VALIDATION_FAILED', '用户名与姓名不能为空');
    }
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
    const roleId = typeof body.roleId === 'string' ? body.roleId.trim() : '';
    const departmentId =
      typeof body.departmentId === 'string' && body.departmentId.trim()
        ? body.departmentId.trim()
        : null;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    const { temporaryPassword, tempPasswordExpiresAt, verifier } = await issueDemoPassword();
    if (hasDemoUsername(username)) {
      return fail(409, 'USERNAME_EXISTS', '用户名已存在', { username: '用户名已存在' });
    }
    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) return fail(400, 'ROLE_NOT_FOUND', '所选角色不存在', { roleId: '所选角色不存在' });
    const dept = departmentId ? departmentsStore.find((d) => d.id === departmentId) : null;

    const user: AdminUser = {
      id: `user-${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName,
      email,
      roleId: role.id,
      roleCode: role.code,
      roleName: role.name,
      departmentId: dept?.id ?? null,
      departmentName: dept?.name ?? null,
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
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    const current = usersStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : current.displayName;
    if (!displayName) {
      return fail(400, 'VALIDATION_FAILED', '姓名不能为空', { displayName: '姓名不能为空' });
    }
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
    const roleId = typeof body.roleId === 'string' ? body.roleId.trim() : current.roleId;
    const departmentId =
      body.departmentId === undefined
        ? current.departmentId
        : typeof body.departmentId === 'string' && body.departmentId.trim()
          ? body.departmentId.trim()
          : null;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;

    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) return fail(400, 'ROLE_NOT_FOUND', '所选角色不存在', { roleId: '所选角色不存在' });
    const dept = departmentId ? departmentsStore.find((d) => d.id === departmentId) : null;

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
      departmentId: dept?.id ?? null,
      departmentName: dept?.name ?? null,
      isSuperAdmin: role.code === 'super_admin',
      enabled,
      updatedAt: nowIso(),
    };
    usersStore[index] = updated;
    await saveDirectory();
    return HttpResponse.json({ data: updated });
  }),

  http.post('/api/users/:id/reset-password', async ({ params, request }) => {
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    // AI modified: match the administrative reset boundary for the active administrator.
    if (params.id === caller.id)
      return fail(409, 'SELF_MODIFICATION_FORBIDDEN', '请在个人中心修改自己的密码');
    const { temporaryPassword, tempPasswordExpiresAt, verifier } = await issueDemoPassword();
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'USER_NOT_FOUND', '用户不存在');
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
    const caller = await requireSuperAdmin(request);
    if (caller instanceof Response) return caller;
    const index = usersStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'USER_NOT_FOUND', '用户不存在');
    const target = usersStore[index]!;
    if (target.id === caller.id) {
      return fail(409, 'CANNOT_DELETE_SELF', '不能删除当前登录账号');
    }
    const activeSuperAdmins = usersStore.filter((u) => u.isSuperAdmin && u.enabled);
    if (target.isSuperAdmin && target.enabled && activeSuperAdmins.length <= 1) {
      return fail(409, 'LAST_SUPER_ADMIN', '系统至少需要保留一名启用中的超级管理员');
    }
    usersStore.splice(index, 1);
    await saveDirectory(new Map([[target.username, null]]));
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Notifications & Announcements ---
];
