import { dataScopeSchema, type DataScope } from '@/api/shared/data-scope';
import { userImportSchema, dictImportSchema, type BatchReport } from '@/api/imports/contracts';
import { accessSessionServer, type DemoPassword, type MockSessionState } from '../auth/mock-store';
import { issueDemoPassword } from '../auth/demo-password';
import { mockAccess } from './settings';
import { HttpResponse } from 'msw/http';
import type { AuditLogRecord } from '@/api/audit-logs/contracts';
import type { DepartmentRecord, DepartmentTreeNode } from '@/api/departments/contracts';
import type { DictItem, DictType } from '@/api/dicts/contracts';
import type { StoredFile } from '@/api/files/contracts';
import type { AnnouncementItem, NotificationItem } from '@/api/notifications/contracts';
import type { PermissionCatalogItem, RoleRecord } from '@/api/roles/contracts';
import type { AdminSession } from '@/api/sessions/contracts';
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

// AI modified: mock retries share the same receipt within the simulated login.
export const writeReceipts = new Map<string, { fingerprint: string; resourceId: string }>();
export function receiptKey(
  request: Request,
  operation: string,
  id = request.headers.get('X-Operation-Id'),
) {
  return id ? JSON.stringify([request.headers.get('X-Auth-Context'), operation, id]) : '';
}

export const nowIso = () => new Date().toISOString();

export const departmentsStore: DepartmentRecord[] = [
  {
    id: 'dept-hq',
    parentId: null,
    code: 'hq',
    name: '总部',
    leaderName: '系统管理员',
    sortOrder: 10,
    enabled: true,
    description: '公司总部与核心管理团队',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-eng',
    parentId: 'dept-hq',
    code: 'eng',
    name: '研发中心',
    leaderName: '陈工',
    sortOrder: 10,
    enabled: true,
    description: '平台研发、架构与基础服务',
    createdAt: '2026-01-01T00:01:00.000Z',
    updatedAt: '2026-01-01T00:01:00.000Z',
  },
  {
    id: 'dept-product',
    parentId: 'dept-hq',
    code: 'product',
    name: '产品设计部',
    leaderName: '林微',
    sortOrder: 20,
    enabled: true,
    description: '产品规划与用户体验设计',
    createdAt: '2026-01-01T00:02:00.000Z',
    updatedAt: '2026-01-01T00:02:00.000Z',
  },
  {
    id: 'dept-ops',
    parentId: 'dept-hq',
    code: 'ops',
    name: '运营支持部',
    leaderName: '周明',
    sortOrder: 30,
    enabled: true,
    description: '客户成功与平台日常运营',
    createdAt: '2026-01-01T00:03:00.000Z',
    updatedAt: '2026-01-01T00:03:00.000Z',
  },
];

export function getMockDepartmentSubtreeIds(rootIds: readonly string[]): Set<string> {
  const visited = new Set<string>();
  const queue = [...rootIds];
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const dept of departmentsStore) {
      if (dept.parentId === id && !visited.has(dept.id)) queue.push(dept.id);
    }
  }
  return visited;
}

export function resolveMockLeader(leaderUserId: string | null | undefined) {
  if (!leaderUserId) return null;
  const user = usersStore.find((u) => u.id === leaderUserId);
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? null,
  };
}

export function buildMockDepartmentTree(
  includeDisabled: boolean,
  scope: Awaited<ReturnType<typeof scopeForSession>>,
): DepartmentTreeNode[] {
  const rows = departmentsStore
    .filter((d) => scope.inDept(d.id) && (includeDisabled || d.enabled))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  const idSet = new Set(rows.map((r) => r.id));
  const build = (parentId: string | null): DepartmentTreeNode[] =>
    rows
      .filter((r) => (r.parentId && idSet.has(r.parentId) ? r.parentId : null) === parentId)
      .map((r) => {
        const children = build(r.id);
        const userCount = usersStore.filter(
          (u) => scope.owns(u.id) && u.departmentId === r.id,
        ).length;
        const totalUserCount =
          userCount +
          children.reduce((sum, child) => sum + (child.totalUserCount ?? child.userCount), 0);
        const hasLeaderUser = Boolean(r.leaderUserId);
        const canSeeLeader = !hasLeaderUser || scope.owns(r.leaderUserId);
        return {
          ...r,
          parentId: r.parentId && scope.inDept(r.parentId) ? r.parentId : null,
          leaderUserId: canSeeLeader ? (r.leaderUserId ?? null) : null,
          leader: canSeeLeader ? resolveMockLeader(r.leaderUserId) : null,
          leaderName: canSeeLeader ? r.leaderName : '',
          userCount,
          totalUserCount,
          children,
        };
      });
  return build(null);
}

export const fileBlobsStore = new Map<string, Blob>();

export const filesStore: StoredFile[] = [
  {
    id: 'file-starter-doc',
    storageDriver: 'local',
    originalName: '系统架构说明.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 673,
    sha256: '2f0188c7de4466480c27cfd761a1dc28a74147e9fb4909590bf2121e2ac7f89f',
    category: 'document',
    uploaderId: 'admin',
    uploaderName: '系统管理员',
    url: '/api/files/file-starter-doc/content',
    downloadUrl: '/api/files/file-starter-doc/content?download=1',
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'file-starter-image',
    storageDriver: 'local',
    originalName: 'brand-banner.png',
    mimeType: 'image/png',
    sizeBytes: 379,
    sha256: '447ba6de97af95b1c6a938934588400e20f02f568c101c6294ae32ad47756b97',
    category: 'image',
    uploaderId: 'admin',
    uploaderName: '系统管理员',
    url: '/api/files/file-starter-image/content',
    downloadUrl: '/api/files/file-starter-image/content?download=1',
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
];

export const announcementsStore: AnnouncementItem[] = [
  {
    id: 'announcement-welcome',
    title: '欢迎使用站内通知中心',
    content:
      '站内通知中心已上线，支持接收系统公告、安全提醒与版本更新通知。超级管理员可在「系统管理 -> 公告管理」中向全员、指定角色或指定用户发布公告。',
    category: 'announcement',
    targetScope: 'all',
    targetIds: [],
    linkUrl: '/notifications',
    senderId: null,
    senderName: 'System',
    recipientCount: 2,
    readCount: 0,
    createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
  },
];

const welcomeNotifications: NotificationItem[] = [
  {
    id: 'notif-welcome',
    announcementId: 'announcement-welcome',
    category: 'announcement',
    title: '欢迎使用站内通知中心',
    content:
      '站内通知中心已上线，支持接收系统公告、安全提醒与版本更新通知。超级管理员可在「系统管理 -> 公告管理」中向全员、指定角色或指定用户发布公告。',
    linkUrl: '/notifications',
    senderName: 'System',
    isRead: false,
    readAt: null,
    createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
  },
  {
    id: 'notif-security-tip',
    announcementId: null,
    category: 'security',
    title: '安全提醒：建议定期检查在线会话',
    content: '您可以在左下角账号菜单中打开「在线设备」查看当前所有活跃登录终端并及时下线异常会话。',
    linkUrl: '/system/sessions',
    senderName: 'System',
    isRead: true,
    readAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
  },
];

// AI modified: delivery and read state belong to each recipient, including in demo mode.
export const mailboxes = new Map<string, NotificationItem[]>();
export function mailbox(userId: string) {
  let messages = mailboxes.get(userId);
  if (!messages) {
    messages = structuredClone(welcomeNotifications);
    mailboxes.set(userId, messages);
  }
  return messages;
}
export async function currentMailbox() {
  const userId = await accessSessionServer((state) => state.session?.user.id);
  return userId ? mailbox(userId) : [];
}
const otherDeviceFixtures: AdminSession[] = [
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

// AI modified: every tab sees the same revoked devices, while the current row follows the active login.
export function listDemoSessions(state: MockSessionState): AdminSession[] {
  const now = Date.now();
  state.otherDevices = (state.otherDevices ?? otherDeviceFixtures).filter(
    (device) =>
      Date.parse(device.idleExpiresAt) > now && Date.parse(device.absoluteExpiresAt) > now,
  );
  const session = state.session;
  if (!session || session.expiresAt <= now) return state.otherDevices;
  const policy = state.sessionPolicy;
  const startedAt = new Date(policy?.startedAt ?? now).toISOString();
  return [
    {
      id: policy?.id ?? 'session-current',
      userId: session.user.id,
      username: session.user.username,
      displayName: session.user.displayName,
      roleName: session.user.roleName,
      isSuperAdmin: session.user.isSuperAdmin,
      remember: policy?.remember ?? false,
      current: true,
      userAgent: navigator.userAgent,
      ipAddress: '127.0.0.1',
      lastActiveAt: policy
        ? new Date(Math.max(policy.startedAt ?? 0, session.expiresAt - policy.idleMs)).toISOString()
        : startedAt,
      idleExpiresAt: new Date(session.expiresAt).toISOString(),
      absoluteExpiresAt: new Date(policy?.absoluteExpiresAt ?? session.expiresAt).toISOString(),
      createdAt: startedAt,
    },
    ...state.otherDevices,
  ];
}

export function revokeDemoSessions(
  state: MockSessionState,
  shouldRevoke: (device: AdminSession) => boolean,
) {
  const devices = listDemoSessions(state);
  const kept = devices.filter((device) => !shouldRevoke(device));
  if (devices.some((device) => device.current) && !kept.some((device) => device.current))
    state.session = null;
  state.otherDevices = kept.filter((device) => !device.current);
  return devices.length - kept.length;
}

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
  return HttpResponse.json(
    { code, message, fieldErrors, requestId: crypto.randomUUID() },
    { status },
  );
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

export const auditLogsStore: AuditLogRecord[] = [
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

export const dictTypesStore: Omit<DictType, 'itemCount'>[] = [
  {
    id: 'dict-type-priority',
    code: 'priority_level',
    name: '优先级',
    description: '工单与任务通用优先级分级',
    isSystem: false,
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dict-type-notice',
    code: 'notice_type',
    name: '通知类型',
    description: '系统站内通知与公告分类',
    isSystem: false,
    enabled: true,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
];

export const dictItemsStore: DictItem[] = [
  {
    id: 'dict-item-p-high',
    dictTypeId: 'dict-type-priority',
    label: '高',
    value: 'high',
    sortOrder: 10,
    color: 'destructive',
    enabled: true,
    description: '需立即处理的紧急事项',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dict-item-p-medium',
    dictTypeId: 'dict-type-priority',
    label: '中',
    value: 'medium',
    sortOrder: 20,
    color: 'warning',
    enabled: true,
    description: '常规排期处理',
    createdAt: '2026-01-01T00:01:00.000Z',
    updatedAt: '2026-01-01T00:01:00.000Z',
  },
  {
    id: 'dict-item-p-low',
    dictTypeId: 'dict-type-priority',
    label: '低',
    value: 'low',
    sortOrder: 30,
    color: 'secondary',
    enabled: true,
    description: '可延后处理',
    createdAt: '2026-01-01T00:02:00.000Z',
    updatedAt: '2026-01-01T00:02:00.000Z',
  },
  {
    id: 'dict-item-n-announcement',
    dictTypeId: 'dict-type-notice',
    label: '系统公告',
    value: 'announcement',
    sortOrder: 10,
    color: 'default',
    enabled: true,
    description: '平台级通知与维护公告',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'dict-item-n-security',
    dictTypeId: 'dict-type-notice',
    label: '安全提醒',
    value: 'security',
    sortOrder: 20,
    color: 'warning',
    enabled: true,
    description: '登录异常、密码过期等安全提示',
    createdAt: '2026-01-02T00:01:00.000Z',
    updatedAt: '2026-01-02T00:01:00.000Z',
  },
  {
    id: 'dict-item-n-release',
    dictTypeId: 'dict-type-notice',
    label: '版本更新',
    value: 'release',
    sortOrder: 30,
    color: 'success',
    enabled: true,
    description: '新功能发布与变更日志',
    createdAt: '2026-01-02T00:02:00.000Z',
    updatedAt: '2026-01-02T00:02:00.000Z',
  },
];

export function hydrateDictType(raw: Omit<DictType, 'itemCount'>): DictType {
  return {
    ...raw,
    itemCount: dictItemsStore.filter((item) => item.dictTypeId === raw.id).length,
  };
}

// AI modified: the account-switching demo has a login even without a directory row.
export function hasDemoUsername(username: string) {
  const name = username.toLowerCase();
  return name === 'other-user' || usersStore.some((user) => user.username.toLowerCase() === name);
}
export async function mockBatch(request: Request, typeId?: string) {
  const denied = await mockAccess(request, typeId ? 'Dict' : 'User');
  if (denied) return denied;
  const input = (await request.json()) as { rows?: unknown[] };
  if (!Array.isArray(input?.rows) || !input.rows.length || input.rows.length > 500)
    return fail(400, 'INVALID_IMPORT', '最多 500 行');
  const report: BatchReport = {
    total: input.rows.length,
    created: 0,
    failed: 0,
    errors: [],
    credentials: [],
  };
  const issuedPasswords = new Map<string, DemoPassword>();
  for (const [i, entry] of input.rows.entries()) {
    const rowNumber =
      typeof entry === 'object' &&
      entry &&
      'rowNumber' in entry &&
      typeof entry.rowNumber === 'number'
        ? entry.rowNumber
        : i + 2;
    try {
      if (typeId) {
        const row = dictImportSchema.parse(entry);
        if (
          !dictTypesStore.some((d) => d.id === typeId) ||
          dictItemsStore.some((d) => d.dictTypeId === typeId && d.value === row.value)
        )
          throw new Error('字典不存在或键值已存在');
        dictItemsStore.unshift({
          ...row,
          id: crypto.randomUUID(),
          dictTypeId: typeId,
          color: 'default',
          description: row.remark,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
      } else {
        const row = userImportSchema.parse(entry);
        const { temporaryPassword, tempPasswordExpiresAt, verifier } = await issueDemoPassword();
        const role = rolesStore.find((r) => r.code === row.roleCode);
        const dept = departmentsStore.find((d) => d.code === row.departmentCode);
        if (!role || (row.departmentCode && !dept) || hasDemoUsername(row.username))
          throw new Error('角色或部门无效，或用户名已存在');
        issuedPasswords.set(row.username, verifier);
        usersStore.unshift({
          id: crypto.randomUUID(),
          username: row.username,
          displayName: row.displayName,
          email: row.email || null,
          enabled: row.enabled,
          roleId: role.id,
          roleName: role.name,
          roleCode: role.code,
          departmentId: dept?.id ?? null,
          departmentName: dept?.name ?? null,
          isSuperAdmin: role.code === 'super_admin',
          mustChangePassword: true,
          tempPasswordExpiresAt,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
        report.credentials!.push({
          username: row.username,
          temporaryPassword,
          tempPasswordExpiresAt,
        });
      }
      report.created++;
    } catch (error) {
      report.failed++;
      report.errors.push({
        rowNumber,
        message: error instanceof Error ? error.message : '导入失败',
      });
    }
  }
  if (!typeId && report.created > 0) await saveDirectory(issuedPasswords);
  return HttpResponse.json({ data: report }, { status: 201 });
}
// AI modified: preserve role assignments and scopes in the isolated demo browser.
export async function restoreDemoDirectory() {
  const saved = await accessSessionServer((state) => state.directory);
  if (saved) {
    if (saved.departments)
      departmentsStore.splice(0, departmentsStore.length, ...saved.departments);
    rolesStore.splice(0, rolesStore.length, ...saved.roles);
    usersStore.splice(0, usersStore.length, ...saved.users);
  }
}
let mockIdSequence = 0;
export function nextMockId(prefix: string): string {
  mockIdSequence += 1;
  return `${prefix}-${Date.now()}-${mockIdSequence}`;
}
export function syncMockUserProfile(
  state: {
    directory?: { roles: RoleRecord[]; users: AdminUser[]; departments?: DepartmentRecord[] };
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
  state.directory = { roles: rolesStore, users: usersStore, departments: departmentsStore };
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
        const userId = (state.directory?.users ?? usersStore).find(
          (user) => user.username === username,
        )?.id;
        const factor = userId ? state.factors?.[userId] : undefined;
        // AI modified: a member who lost the bound device still needs their saved recovery code.
        if (factor && userId && !verifier) delete state.factors![userId];
        else if (factor && !factor.secret) delete factor.recoveryHash;
        if (userId) revokeDemoSessions(state, (device) => device.userId === userId);
        if (verifier) passwords.set(username, verifier);
        else passwords.delete(username);
      }
      state.passwords = Object.fromEntries(passwords);
    }
    state.directory = { roles: rolesStore, users: usersStore, departments: departmentsStore };
  });
}
export function roleScopeEdit(body: Record<string, unknown>) {
  if (body.dataScope === undefined && body.customDeptIds === undefined) return {};
  const parsed = dataScopeSchema.safeParse(body.dataScope);
  if (!parsed.success) return null;
  if (parsed.data !== 'custom') return { dataScope: parsed.data, customDeptIds: [] };
  const ids = body.customDeptIds;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    !ids.every(
      (id): id is string =>
        typeof id === 'string' && departmentsStore.some((dept) => dept.id === id),
    )
  )
    return null;
  return { dataScope: parsed.data, customDeptIds: [...new Set<string>(ids)] };
}
export function demoDirectoryUser(name: string, directory?: MockSessionState['directory']) {
  const user = (directory?.users ?? usersStore).find((u) => u.username === name),
    role = (directory?.roles ?? rolesStore).find((r) => r.id === user?.roleId);
  if (!user || !role) return undefined;
  const selected = (directory?.departments ?? departmentsStore)
    .filter((d) => role.customDeptIds?.includes(d.id))
    .map((d) => d.id);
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
export async function scopeForSession() {
  const session = await accessSessionServer((state) => state.session);
  const user = session?.user;
  const role = rolesStore.find((r) => r.id === user?.roleId),
    mode: DataScope = user ? (role?.dataScope ?? user.dataScope ?? 'all') : 'self';
  const own = user?.departmentId;
  const departments =
    mode === 'custom'
      ? departmentsStore
          .filter((d) => (role?.customDeptIds ?? user?.customDeptIds ?? []).includes(d.id))
          .map((d) => d.id)
      : mode === 'dept_and_sub' && own
        ? [...getMockDepartmentSubtreeIds([own])]
        : mode === 'dept' && own
          ? [own]
          : [];
  const all = !!user && (user.isSuperAdmin || mode === 'all'),
    self = !all && !departments.length;
  const userIds = all
    ? undefined
    : new Set([
        ...(user?.id ? [user.id] : []),
        ...usersStore.filter((u) => departments.includes(u.departmentId ?? '')).map((u) => u.id),
      ]);
  const deptIds = all ? undefined : new Set(self && own ? [own] : departments);
  return {
    session,
    user,
    userIds,
    deptIds,
    self,
    owns: (id: string | null | undefined) =>
      !userIds || (typeof id === 'string' && id.length > 0 && userIds.has(id)),
    inDept: (id: unknown) => !deptIds || (typeof id === 'string' && deptIds.has(id)),
  };
}
export const scopeDenied = () => fail(403, 'DATA_SCOPE_DENIED', '当前数据范围不允许访问该记录');
