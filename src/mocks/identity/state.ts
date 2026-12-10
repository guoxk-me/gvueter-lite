import { createClientId } from '@/utils';
import { accessSessionServer, type DemoPassword, type MockSessionState } from '../auth/mock-store';
import { HttpResponse } from 'msw/http';
import type { PermissionCatalogItem, RoleRecord } from '@/api/roles/contracts';
import type { AdminUser } from '@/api/users/contracts';

export const PERMISSION_CATALOG: readonly PermissionCatalogItem[] = [
  {
    key: 'read:Components',
    action: 'read',
    subject: 'Components',
    label: '访问组件中心',
    group: '组件中心',
  },
  {
    key: 'read:Department',
    action: 'read',
    subject: 'Department',
    label: '查看组织架构',
    group: '组织架构',
  },
  {
    key: 'manage:Department',
    action: 'manage',
    subject: 'Department',
    label: '管理组织架构',
    group: '组织架构',
  },
  {
    key: 'manage:Dict',
    action: 'manage',
    subject: 'Dict',
    label: '管理数据字典',
    group: '系统运维',
  },
  {
    key: 'manage:Announcement',
    action: 'manage',
    subject: 'Announcement',
    label: '管理站内公告',
    group: '系统运维',
  },
  {
    key: 'manage:Setting',
    action: 'manage',
    subject: 'Setting',
    label: '管理系统参数',
    group: '系统运维',
  },
  {
    key: 'manage:File',
    action: 'manage',
    subject: 'File',
    label: '管理文件存储',
    group: '系统运维',
  },
  {
    key: 'read:AuditLog',
    action: 'read',
    subject: 'AuditLog',
    label: '查看审计日志',
    group: '系统运维',
  },
];

export const nowIso = () => new Date().toISOString();

export const rolesStore: RoleRecord[] = [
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
    description: '标准业务操作账号，可按授权范围访问工作区。',
    isSystem: false,
    permissions: [{ action: 'read', subject: 'Components' }],
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'role-viewer',
    code: 'viewer',
    name: '只读访客',
    description: '仅允许访问首页与基础个人工作区。',
    isSystem: false,
    permissions: [{ action: 'read', subject: 'Components' }],
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  },
];

export const usersStore: AdminUser[] = [
  {
    id: 'admin',
    username: 'admin',
    displayName: '系统管理员',
    email: 'admin@example.com',
    roleId: 'role-super-admin',
    roleCode: 'super_admin',
    roleName: '超级管理员',
    departmentId: 'dept-hq',
    departmentName: '总部',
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
    departmentId: 'dept-product',
    departmentName: '产品设计部',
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
    departmentId: 'dept-eng',
    departmentName: '研发中心',
    isSuperAdmin: false,
    enabled: false,
    mustChangePassword: true,
    tempPasswordExpiresAt: '2026-12-31T23:59:59.000Z',
    createdAt: '2026-01-08T10:15:00.000Z',
    updatedAt: '2026-01-08T10:15:00.000Z',
  },
];

export function fail(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
) {
  return HttpResponse.json({ code, message, fieldErrors, requestId: createClientId() }, { status });
}

export function parsePermissionList(raw: unknown): Array<{ action: string; subject: string }> {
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

export function hasDemoUsername(username: string) {
  const name = username.toLowerCase();
  return name === 'other-user' || usersStore.some((user) => user.username.toLowerCase() === name);
}
export async function restoreDemoDirectory() {
  const saved = await accessSessionServer((state) => state.directory);
  if (saved) {
    rolesStore.splice(0, rolesStore.length, ...saved.roles);
    usersStore.splice(0, usersStore.length, ...saved.users);
  }
}
export function syncMockUserProfile(
  state: {
    directory?: { roles: RoleRecord[]; users: AdminUser[] };
  },
  username: string,
  displayName: string,
  email: string | null,
) {
  const index = usersStore.findIndex((user) => user.username === username);
  if (index === -1) return;
  usersStore[index] = {
    ...usersStore[index]!,
    displayName,
    email,
    updatedAt: nowIso(),
  };
  state.directory = { roles: rolesStore, users: usersStore };
}
export function finishDemoPasswordChange(state: MockSessionState, username: string) {
  // AI modified: clear the issued-password flags in both the current tab and persisted directory.
  for (const directory of [usersStore, state.directory?.users]) {
    const user = directory?.find((account) => account.username === username);
    if (user) {
      user.mustChangePassword = false;
      user.tempPasswordExpiresAt = null;
    }
  }
}
export function saveDirectory(passwordChanges?: ReadonlyMap<string, DemoPassword | null>) {
  return accessSessionServer((state) => {
    // AI modified: commit the directory and its issued credentials in one IndexedDB transaction.
    if (passwordChanges) {
      const passwords = new Map(Object.entries(state.passwords ?? {}));
      for (const [username, verifier] of passwordChanges) {
        if (verifier) passwords.set(username, verifier);
        else passwords.delete(username);
      }
      state.passwords = Object.fromEntries(passwords);
    }
    state.directory = { roles: rolesStore, users: usersStore };
  });
}
export function demoDirectoryUser(name: string, directory?: MockSessionState['directory']) {
  const user = (directory?.users ?? usersStore).find((u) => u.username === name),
    role = (directory?.roles ?? rolesStore).find((r) => r.id === user?.roleId);
  if (!user || !role) return undefined;
  const selected = role.customDeptIds ?? [];
  const mode = role.dataScope ?? 'all';
  const hasNoDepartments =
    (mode === 'custom' && !selected.length) ||
    ((mode === 'dept' || mode === 'dept_and_sub') && !user.departmentId);
  return {
    id: user.id,
    username: user.username,
    // AI modified: retain the preview labels while using the current directory grants.
    displayName:
      user.id === 'admin' && user.displayName === '系统管理员' ? '示例用户' : user.displayName,
    email: user.email,
    enabled: user.enabled,
    departmentId: user.departmentId,
    departmentName: user.departmentName,
    roleId: role.id,
    roleName: user.id === 'admin' && role.code === 'super_admin' ? '预览账号' : role.name,
    roleCode: role.code,
    permissions: role.permissions,
    isSuperAdmin: role.code === 'super_admin',
    dataScope: hasNoDepartments ? ('self' as const) : mode,
    customDeptIds: mode === 'custom' ? selected : [],
  };
}
