import { mockJobHandlers } from './jobs';
import { dataScopeSchema, type DataScope } from '../../types/data-scope';
import { demoSecurityOverview, loginEvents, unlockDemoLogin } from './login-security';
import { userImportSchema, dictImportSchema, type BatchReport } from '@/types/table-import';
import { accessSessionServer } from '../auth/mock-store';
import samplePdf from './fixtures/architecture.pdf?url';
import sampleImage from './fixtures/brand-banner.png?url';
import { csvCell } from '@/components/table/table-csv';
import { mockAccess, readMockSettings, settingsHandlers } from './settings';
import { http, HttpResponse } from 'msw/http';
import type { AuditLogRecord } from '@/api/audit-logs/contracts';
import type { DepartmentRecord, DepartmentTreeNode } from '@/api/departments/contracts';
import type { DictColor, DictItem, DictType } from '@/api/dicts/contracts';
import type { StoredFile } from '@/api/files/contracts';
import type {
  AnnouncementItem,
  AnnouncementTargetScope,
  NotificationItem,
} from '@/api/notifications/contracts';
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
const writeReceipts = new Map<string, { fingerprint: string; resourceId: string }>();
function receiptKey(
  request: Request,
  operation: string,
  id = request.headers.get('X-Operation-Id'),
) {
  return id ? JSON.stringify([request.headers.get('X-Auth-Context'), operation, id]) : '';
}

const nowIso = () => new Date().toISOString();

const departmentsStore: DepartmentRecord[] = [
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

function getMockDepartmentSubtreeIds(rootIds: readonly string[]): Set<string> {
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

function resolveMockLeader(leaderUserId: string | null | undefined) {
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

function buildMockDepartmentTree(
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
        return {
          ...r,
          parentId: r.parentId && scope.inDept(r.parentId) ? r.parentId : null,
          leaderUserId: scope.owns(r.leaderUserId) ? (r.leaderUserId ?? null) : null,
          leader: scope.owns(r.leaderUserId) ? resolveMockLeader(r.leaderUserId) : null,
          leaderName: scope.owns(r.leaderUserId) ? r.leaderName : '',
          userCount,
          totalUserCount,
          children,
        };
      });
  return build(null);
}

const fileBlobsStore = new Map<string, Blob>();

const filesStore: StoredFile[] = [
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

const announcementsStore: AnnouncementItem[] = [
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
const mailboxes = new Map<string, NotificationItem[]>();
function mailbox(userId: string) {
  let messages = mailboxes.get(userId);
  if (!messages) {
    messages = structuredClone(welcomeNotifications);
    mailboxes.set(userId, messages);
  }
  return messages;
}
async function currentMailbox() {
  const userId = await accessSessionServer((state) => state.session?.user.id);
  return userId ? mailbox(userId) : [];
}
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

const dictTypesStore: Omit<DictType, 'itemCount'>[] = [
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

const dictItemsStore: DictItem[] = [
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

function hydrateDictType(raw: Omit<DictType, 'itemCount'>): DictType {
  return {
    ...raw,
    itemCount: dictItemsStore.filter((item) => item.dictTypeId === raw.id).length,
  };
}

async function mockBatch(request: Request, typeId?: string) {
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
        const role = rolesStore.find((r) => r.code === row.roleCode);
        const dept = departmentsStore.find((d) => d.code === row.departmentCode);
        if (
          !role ||
          (row.departmentCode && !dept) ||
          usersStore.some((u) => u.username.toLowerCase() === row.username.toLowerCase())
        )
          throw new Error('角色或部门无效，或用户名已存在');
        const tempPasswordExpiresAt = new Date(Date.now() + 86400000).toISOString();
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
          temporaryPassword: generateTempPassword(),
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
function saveDirectory() {
  return accessSessionServer((state) => {
    state.directory = { roles: rolesStore, users: usersStore, departments: departmentsStore };
  });
}
function roleScopeEdit(body: Record<string, unknown>) {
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
export function demoDirectoryUser(name: string) {
  const user = usersStore.find((u) => u.username === name),
    role = rolesStore.find((r) => r.id === user?.roleId);
  if (!user || !role) return undefined;
  const selected = departmentsStore
    .filter((d) => role.customDeptIds?.includes(d.id))
    .map((d) => d.id);
  const mode = role.dataScope ?? 'all';
  const hasNoDepartments =
    (mode === 'custom' && !selected.length) ||
    ((mode === 'dept' || mode === 'dept_and_sub') && !user.departmentId);
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    enabled: user.enabled,
    departmentId: user.departmentId,
    departmentName: user.departmentName,
    roleId: role.id,
    roleName: role.name,
    roleCode: role.code,
    permissions: role.permissions,
    isSuperAdmin: role.isSystem,
    dataScope: hasNoDepartments ? ('self' as const) : mode,
    customDeptIds: mode === 'custom' ? selected : [],
  };
}
async function scopeForSession() {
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
        user?.id ?? '',
        ...usersStore.filter((u) => departments.includes(u.departmentId ?? '')).map((u) => u.id),
      ]);
  const deptIds = all ? undefined : new Set(self && own ? [own] : departments);
  return {
    session,
    user,
    userIds,
    deptIds,
    self,
    owns: (id: string | null | undefined) => !userIds || userIds.has(id ?? ''),
    inDept: (id: unknown) => !deptIds || (typeof id === 'string' && deptIds.has(id)),
  };
}
const scopeDenied = () => fail(403, 'DATA_SCOPE_DENIED', '当前数据范围不允许访问该记录');
export const identityHandlers = [
  http.get(
    '/api/security/login-overview',
    async ({ request }) =>
      (await mockAccess(request, 'AuditLog', 'read')) ??
      HttpResponse.json({ data: await demoSecurityOverview((await scopeForSession()).userIds) }),
  ),
  http.post('/api/security/login-locks/:id/unlock', async ({ request, params }) => {
    const denied = await mockAccess(request);
    if (denied) return denied;
    const { user } = await scopeForSession();
    if (!user?.isSuperAdmin) return fail(403, 'FORBIDDEN', '权限不足');
    if (!usersStore.some((u) => u.id === params.id) && params.id !== 'other-user')
      return fail(404, 'USER_NOT_FOUND', '账号不存在');
    await unlockDemoLogin(String(params.id), user.id);
    return HttpResponse.json({ data: { unlocked: true } });
  }),
  http.post('/api/users/import', ({ request }) => mockBatch(request)),
  http.post('/api/dicts/types/:typeId/items/import', ({ request, params }) =>
    mockBatch(request, String(params.typeId)),
  ),
  ...settingsHandlers,
  ...mockJobHandlers((entry) => auditLogsStore.unshift(entry)),
  // AI modified: mirror the real monitor's super-admin gate and directory counts.
  http.get('/api/system/monitor', async ({ request }) => {
    const denied = await mockAccess(request);
    if (denied) return denied;
    if (!(await accessSessionServer((state) => !!state.session?.user.isSuperAdmin)))
      return fail(403, 'FORBIDDEN', '权限不足');
    const uptime = Math.floor(performance.now() / 1000);
    const used = 160 + (uptime % 30);
    const mib = 1024 ** 2;
    return HttpResponse.json({
      data: {
        capturedAt: nowIso(),
        runtime: {
          nodeVersion: 'v24 (demo)',
          platform: 'linux',
          arch: 'x64',
          pid: 42,
          uptimeSeconds: uptime,
        },
        memory: {
          rssBytes: used * mib,
          heapUsedBytes: Math.floor(used / 2) * mib,
          heapTotalBytes: 128 * mib,
          systemTotalBytes: 4096 * mib,
          systemFreeBytes: (2800 - used) * mib,
        },
        cpu: { cores: 4, loadAverage: [0.32, 0.28, 0.2] },
        database: {
          status: 'up',
          latencyMs: 3,
          version: '18 (demo)',
          databaseSizeBytes: 24 * mib,
          activeConnections: 3,
          tables: {
            users: usersStore.length,
            roles: rolesStore.length,
            activeSessions: sessionsStore.length,
            auditLogs: auditLogsStore.length,
            storedFiles: filesStore.length,
            departments: departmentsStore.length,
          },
        },
        storage: { driver: 'local', maxFileSizeMb: readMockSettings().upload.maxFileSizeMb },
      },
    });
  }),
  http.get('/api/dashboard/overview', async ({ request }) => {
    const denied = await mockAccess(request);
    if (denied) return denied;
    const global = await accessSessionServer((state) => !!state.session?.user.isSuperAdmin);
    const days = new URL(request.url).searchParams.get('days') === '30' ? 30 : 7;
    const activityTrend = Array.from({ length: days }, (_, i) => ({
      date: new Date(Date.now() - (days - i - 1) * 86400000).toISOString().slice(0, 10),
      logins: global ? 2 + (i % 4) : 1,
      operations: global ? 5 + ((i * 9) % 17) : i % 3,
    }));
    return HttpResponse.json({
      data: {
        scope: global ? 'global' : 'personal',
        activityTrend,
        roleDistribution: global
          ? rolesStore.map((role) => ({
              roleCode: role.code,
              roleName: role.name,
              count: usersStore.filter((user) => user.roleId === role.id).length,
            }))
          : [],
        deviceDistribution: global ? [] : [{ category: 'desktop', count: 1 }],
        actionBreakdown: [
          { category: 'auth.login', count: activityTrend.reduce((n, d) => n + d.logins, 0) },
        ],
      },
    });
  }),
  http.get('/api/dicts/options/:code', ({ params }) => {
    const type = dictTypesStore.find((t) => t.code === params.code && t.enabled);
    if (!type) return HttpResponse.json({ data: [] });
    const options = dictItemsStore
      .filter((item) => item.dictTypeId === type.id && item.enabled)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ label, value, color, sortOrder, description }) => ({
        label,
        value,
        color,
        sortOrder,
        description,
      }));
    return HttpResponse.json({ data: options });
  }),

  http.get('/api/dicts/types', ({ request }) => {
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const enabledOnly =
      url.searchParams.get('enabledOnly') === 'true' || url.searchParams.get('enabledOnly') === '1';
    const filtered = dictTypesStore
      .filter((t) => {
        if (enabledOnly && !t.enabled) return false;
        if (keyword) {
          return `${t.code} ${t.name} ${t.description}`.toLowerCase().includes(keyword);
        }
        return true;
      })
      .map(hydrateDictType);
    return HttpResponse.json({ data: { records: filtered, total: filtered.length } });
  }),

  http.post('/api/dicts/types', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;
    if (dictTypesStore.some((t) => t.code === code)) {
      return fail(409, 'DICT_TYPE_CODE_EXISTS', '字典编码已存在', { code: '字典编码已存在' });
    }
    const created: Omit<DictType, 'itemCount'> = {
      id: `dict-type-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name,
      description,
      isSystem: false,
      enabled,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    dictTypesStore.push(created);
    return HttpResponse.json({ data: hydrateDictType(created) }, { status: 201 });
  }),

  http.patch('/api/dicts/types/:id', async ({ params, request }) => {
    const index = dictTypesStore.findIndex((t) => t.id === params.id);
    if (index === -1) return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    const body = (await request.json()) as Record<string, unknown>;
    const current = dictTypesStore[index]!;
    const updated: Omit<DictType, 'itemCount'> = {
      ...current,
      name: typeof body.name === 'string' ? body.name.trim() : current.name,
      description:
        typeof body.description === 'string' ? body.description.trim() : current.description,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      updatedAt: nowIso(),
    };
    dictTypesStore[index] = updated;
    return HttpResponse.json({ data: hydrateDictType(updated) });
  }),

  http.delete('/api/dicts/types/:id', ({ params }) => {
    const index = dictTypesStore.findIndex((t) => t.id === params.id);
    if (index === -1) return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    const target = dictTypesStore[index]!;
    if (target.isSystem) return fail(403, 'SYSTEM_DICT_PROTECTED', '系统内置字典不可删除');
    if (dictItemsStore.some((item) => item.dictTypeId === target.id)) {
      return fail(409, 'DICT_TYPE_IN_USE', '该字典类型下仍有字典项，请先清空字典项后再删除');
    }
    dictTypesStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),

  http.get('/api/dicts/types/:typeId/items', ({ params, request }) => {
    const typeId = String(params.typeId);
    if (!dictTypesStore.some((t) => t.id === typeId)) {
      return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    }
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const enabledOnly =
      url.searchParams.get('enabledOnly') === 'true' || url.searchParams.get('enabledOnly') === '1';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 50) || 50),
    );
    const filtered = dictItemsStore
      .filter((item) => {
        if (item.dictTypeId !== typeId) return false;
        if (enabledOnly && !item.enabled) return false;
        if (keyword) {
          return `${item.label} ${item.value} ${item.description}`.toLowerCase().includes(keyword);
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: { records: filtered.slice(start, start + pageSize), total: filtered.length },
    });
  }),

  http.post('/api/dicts/types/:typeId/items', async ({ params, request }) => {
    const typeId = String(params.typeId);
    if (!dictTypesStore.some((t) => t.id === typeId)) {
      return fail(404, 'DICT_TYPE_NOT_FOUND', '字典类型不存在');
    }
    const body = (await request.json()) as Record<string, unknown>;
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    const value = typeof body.value === 'string' ? body.value.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const sortOrder = Number.isFinite(Number(body.sortOrder))
      ? Math.trunc(Number(body.sortOrder))
      : 0;
    const color = (typeof body.color === 'string' ? body.color : 'default') as DictColor;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    if (dictItemsStore.some((item) => item.dictTypeId === typeId && item.value === value)) {
      return fail(409, 'DICT_ITEM_VALUE_EXISTS', '同一字典类型下键值已存在', {
        value: '该键值已存在',
      });
    }
    const created: DictItem = {
      id: `dict-item-${crypto.randomUUID().slice(0, 8)}`,
      dictTypeId: typeId,
      label,
      value,
      sortOrder,
      color,
      enabled,
      description,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    dictItemsStore.push(created);
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/dicts/types/:typeId/items/:itemId', async ({ params, request }) => {
    const typeId = String(params.typeId);
    const itemId = String(params.itemId);
    const index = dictItemsStore.findIndex(
      (item) => item.id === itemId && item.dictTypeId === typeId,
    );
    if (index === -1) return fail(404, 'DICT_ITEM_NOT_FOUND', '字典项不存在');
    const current = dictItemsStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const nextValue = typeof body.value === 'string' ? body.value.trim() : current.value;
    if (
      nextValue !== current.value &&
      dictItemsStore.some((item) => item.dictTypeId === typeId && item.value === nextValue)
    ) {
      return fail(409, 'DICT_ITEM_VALUE_EXISTS', '同一字典类型下键值已存在', {
        value: '该键值已存在',
      });
    }
    const updated: DictItem = {
      ...current,
      label: typeof body.label === 'string' ? body.label.trim() : current.label,
      value: nextValue,
      sortOrder: Number.isFinite(Number(body.sortOrder))
        ? Math.trunc(Number(body.sortOrder))
        : current.sortOrder,
      color: (typeof body.color === 'string' ? body.color : current.color) as DictColor,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      description:
        typeof body.description === 'string' ? body.description.trim() : current.description,
      updatedAt: nowIso(),
    };
    dictItemsStore[index] = updated;
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/dicts/types/:typeId/items/:itemId', ({ params }) => {
    const index = dictItemsStore.findIndex(
      (item) => item.id === params.itemId && item.dictTypeId === params.typeId,
    );
    if (index === -1) return fail(404, 'DICT_ITEM_NOT_FOUND', '字典项不存在');
    dictItemsStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),
  http.get(/\/api\/(audit-logs(?:\/export)?|security\/failed-logins)$/, async ({ request }) => {
    const denial = await mockAccess(request, 'AuditLog', 'read');
    if (denial) return denial;
    const scope = await scopeForSession();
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
    const failuresOnly = url.pathname.endsWith('/failed-logins');
    const filtered = [...(await loginEvents()), ...auditLogsStore].filter((item) => {
      if (
        !scope.owns(item.actorUserId) ||
        (failuresOnly &&
          (!['auth.login', 'auth.unlock_screen'].includes(item.action) ||
            item.status !== 'failure'))
      )
        return false;
      if (url.searchParams.get('reason') && item.detail.reason !== url.searchParams.get('reason'))
        return false;
      if (url.searchParams.get('ipAddress') && item.ipAddress !== url.searchParams.get('ipAddress'))
        return false;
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
    filtered.sort(
      (left, right) =>
        right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id),
    );
    if (url.pathname.endsWith('/export')) {
      // AI modified: share the permission, data scope and submitted filters with the list.
      const columns = [
        'id',
        'createdAt',
        'action',
        'status',
        'actorUserId',
        'actorUsername',
        'actorDisplayName',
        'targetType',
        'targetId',
        'targetLabel',
        'ipAddress',
        'userAgent',
        'detail',
      ] as const;
      const records = filtered.slice(0, 5000);
      const lines = [
        columns.join(','),
        ...records.map((row) =>
          columns
            .map((key) => csvCell(key === 'detail' ? JSON.stringify(row.detail) : row[key]))
            .join(','),
        ),
      ];
      auditLogsStore.unshift({
        id: crypto.randomUUID(),
        createdAt: nowIso(),
        action: 'audit.exported',
        status: 'success',
        actorUserId: scope.user?.id ?? null,
        actorUsername: scope.user?.username ?? '',
        actorDisplayName: scope.user?.displayName ?? '',
        targetType: 'audit_log',
        targetId: null,
        targetLabel: '',
        ipAddress: '',
        userAgent: request.headers.get('user-agent') ?? '',
        detail: { records: records.length, truncated: filtered.length > records.length },
      });
      return new HttpResponse('\uFEFF' + lines.join('\r\n') + '\r\n', {
        headers: {
          'Content-Type': 'text/csv;charset=utf-8',
          'Content-Disposition': 'attachment; filename="audit-logs.csv"',
          'X-Export-Truncated': String(filtered.length > records.length),
        },
      });
    }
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
    await saveDirectory();
    for (let i = 0; i < usersStore.length; i++) {
      if (usersStore[i]!.roleId === updated.id) {
        usersStore[i] = { ...usersStore[i]!, roleName: updated.name };
      }
    }
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/roles/:id', async ({ params }) => {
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

  http.get('/api/users', ({ request }) => {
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
    const departmentId =
      typeof body.departmentId === 'string' && body.departmentId.trim()
        ? body.departmentId.trim()
        : null;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    if (usersStore.some((item) => item.username.toLowerCase() === username.toLowerCase())) {
      return fail(409, 'USERNAME_EXISTS', '用户名已存在', { username: '用户名已存在' });
    }
    const role = rolesStore.find((item) => item.id === roleId);
    if (!role) return fail(400, 'ROLE_NOT_FOUND', '所选角色不存在', { roleId: '所选角色不存在' });
    const dept = departmentId ? departmentsStore.find((d) => d.id === departmentId) : null;

    const tempPasswordExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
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
    await saveDirectory();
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

  http.post('/api/users/:id/reset-password', ({ params }) => {
    // AI modified: match the administrative reset boundary for the mock administrator.
    if (params.id === 'admin')
      return fail(409, 'SELF_MODIFICATION_FORBIDDEN', '请在个人中心修改自己的密码');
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

  http.delete('/api/users/:id', async ({ params }) => {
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
    await saveDirectory();
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Notifications & Announcements ---

  http.get('/api/notifications/unread-count', async () => {
    const notificationsStore = await currentMailbox();
    const unreadCount = notificationsStore.filter((item) => !item.isRead).length;
    return HttpResponse.json({ data: { unreadCount } });
  }),

  http.get('/api/notifications', async ({ request }) => {
    const notificationsStore = await currentMailbox();
    const url = new URL(request.url);
    const status = url.searchParams.get('status') ?? 'all';
    const category = url.searchParams.get('category')?.trim() ?? '';
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);

    const filtered = notificationsStore
      .filter((item) => {
        if (status === 'unread' && item.isRead) return false;
        if (status === 'read' && !item.isRead) return false;
        if (category && item.category !== category) return false;
        if (
          keyword &&
          !item.title.toLowerCase().includes(keyword) &&
          !item.content.toLowerCase().includes(keyword)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const start = (page - 1) * pageSize;
    const unreadCount = notificationsStore.filter((item) => !item.isRead).length;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
        unreadCount,
      },
    });
  }),

  http.post('/api/notifications/read-all', async () => {
    const notificationsStore = await currentMailbox();
    let updated = 0;
    const timestamp = nowIso();
    for (const item of notificationsStore) {
      if (!item.isRead) {
        item.isRead = true;
        item.readAt = timestamp;
        updated += 1;
      }
    }
    return HttpResponse.json({ data: { updated } });
  }),

  http.post('/api/notifications/:id/read', async ({ params }) => {
    const notificationsStore = await currentMailbox();
    const target = notificationsStore.find((item) => item.id === params.id);
    if (!target) return fail(404, 'NOTIFICATION_NOT_FOUND', '通知不存在');
    if (!target.isRead) {
      target.isRead = true;
      target.readAt = nowIso();
    }
    return HttpResponse.json({ data: target });
  }),

  http.delete('/api/notifications/:id', async ({ params }) => {
    const notificationsStore = await currentMailbox();
    const index = notificationsStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'NOTIFICATION_NOT_FOUND', '通知不存在');
    notificationsStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),

  http.get('/api/admin/announcements/recipients/:scope', async ({ request, params }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const search = new URL(request.url).searchParams;
    const keyword = search.get('keyword')?.trim().toLowerCase() ?? '';
    const pageSize = Math.min(100, Math.max(1, Number(search.get('pageSize')) || 20));
    const offset = (Math.max(1, Number(search.get('page')) || 1) - 1) * pageSize;
    const options =
      params.scope === 'roles'
        ? rolesStore.map((role) => ({ value: role.id, label: role.name }))
        : usersStore
            .filter((user) => user.enabled && scope.owns(user.id))
            .map((user) => ({ value: user.id, label: `${user.displayName} (${user.username})` }));
    const matches = options.filter((option) => option.label.toLowerCase().includes(keyword));
    return HttpResponse.json({
      data: { records: matches.slice(offset, offset + pageSize), total: matches.length },
    });
  }),

  http.get('/api/admin/announcements', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const url = new URL(request.url);
    const category = url.searchParams.get('category')?.trim() ?? '';
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);

    const filtered = announcementsStore
      .filter((item) => {
        if (!scope.owns(item.senderId)) return false;
        if (category && item.category !== category) return false;
        if (
          keyword &&
          !item.title.toLowerCase().includes(keyword) &&
          !item.content.toLowerCase().includes(keyword)
        ) {
          return false;
        }
        return true;
      })
      .map((item) => ({
        ...item,
        readCount: [...mailboxes.values()]
          .flat()
          .filter((n) => n.announcementId === item.id && n.isRead).length,
      }));

    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.get('/api/auth/write-receipts/:operation/:id', ({ request, params }) =>
    HttpResponse.json({
      data: writeReceipts.has(receiptKey(request, String(params.operation), String(params.id))),
    }),
  ),
  http.post('/api/admin/announcements', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const category =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim()
        : 'announcement';
    const rawScope = typeof body.targetScope === 'string' ? body.targetScope.trim() : 'all';
    const targetScope: AnnouncementTargetScope =
      rawScope === 'roles' || rawScope === 'departments' || rawScope === 'users' ? rawScope : 'all';
    const targetIds = Array.isArray(body.targetIds)
      ? body.targetIds.filter((item): item is string => typeof item === 'string')
      : [];
    const linkUrl =
      typeof body.linkUrl === 'string' && body.linkUrl.trim() ? body.linkUrl.trim() : null;

    if (!title || !content) {
      return fail(400, 'VALIDATION_FAILED', '公告标题与内容不能为空');
    }

    const key = receiptKey(request, 'publish-announcement');
    const fingerprint = JSON.stringify([
      title,
      content,
      category,
      targetScope,
      [...new Set(targetIds)].sort(),
      linkUrl,
    ]);
    const receipt = writeReceipts.get(key);
    if (receipt) {
      if (receipt.fingerprint !== fingerprint)
        return fail(409, 'OPERATION_CONTENT_CHANGED', '操作内容已变化');
      const original = announcementsStore.find(
        (announcement) => announcement.id === receipt.resourceId,
      );
      return original
        ? HttpResponse.json({ data: original }, { status: 201 })
        : fail(410, 'OPERATION_RESOURCE_REMOVED', '对应记录已删除');
    }
    const deptSubtree =
      targetScope === 'departments' ? getMockDepartmentSubtreeIds(targetIds) : null;
    if (targetScope === 'users' && targetIds.some((id) => !scope.owns(id))) return scopeDenied();
    if (targetScope === 'departments' && targetIds.some((id) => !scope.inDept(id)))
      return scopeDenied();
    const recipients = (
      targetScope === 'all'
        ? usersStore.filter((u) => u.enabled)
        : targetScope === 'roles'
          ? usersStore.filter((u) => u.enabled && targetIds.includes(u.roleId))
          : targetScope === 'departments'
            ? usersStore.filter(
                (u) => u.enabled && u.departmentId && deptSubtree!.has(u.departmentId),
              )
            : usersStore.filter((u) => u.enabled && targetIds.includes(u.id))
    ).filter((u) => scope.owns(u.id));

    if (!recipients.length) {
      return fail(400, 'ANNOUNCEMENT_NO_RECIPIENTS', '未匹配到可接收该公告的活跃用户');
    }

    const createdAt = nowIso();
    const id = `announcement-${Date.now()}`;
    const created: AnnouncementItem = {
      id,
      title,
      content,
      category,
      targetScope,
      targetIds,
      linkUrl,
      senderId: scope.user?.id ?? null,
      senderName: scope.user?.displayName ?? '',
      recipientCount: recipients.length,
      readCount: 0,
      createdAt,
    };
    if (key) writeReceipts.set(key, { fingerprint, resourceId: id });
    announcementsStore.unshift(created);
    for (const recipient of recipients)
      mailbox(recipient.id).unshift({
        id: `notif-${Date.now()}`,
        announcementId: id,
        category,
        title,
        content,
        linkUrl,
        senderName: created.senderName,
        isRead: false,
        readAt: null,
        createdAt,
      });
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.delete('/api/admin/announcements/:id', async ({ params, request }) => {
    const scope = await scopeForSession();
    if (!scope.owns(announcementsStore.find((post) => post.id === params.id)?.senderId))
      return scopeDenied();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const index = announcementsStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'ANNOUNCEMENT_NOT_FOUND', '公告不存在');
    const [removed] = announcementsStore.splice(index, 1);
    for (const notificationsStore of mailboxes.values())
      for (let i = notificationsStore.length - 1; i >= 0; i -= 1) {
        if (notificationsStore[i]?.announcementId === removed!.id) {
          notificationsStore.splice(i, 1);
        }
      }
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Files Storage ---

  http.get('/api/files', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'File', 'manage');
    if (denial) return denial;
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const category = url.searchParams.get('category')?.trim() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);

    const filtered = filesStore.filter((item) => {
      if (!scope.owns(item.uploaderId)) return false;
      if (category && item.category !== category) return false;
      if (
        keyword &&
        !item.originalName.toLowerCase().includes(keyword) &&
        !item.uploaderName.toLowerCase().includes(keyword) &&
        !item.mimeType.toLowerCase().includes(keyword)
      ) {
        return false;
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

  http.post('/api/files/upload', async ({ request }) => {
    const scope = await scopeForSession();
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return fail(400, 'FILE_REQUIRED', '请选择需要上传的文件');
    }
    const mimeType = (file.type || 'application/octet-stream').toLowerCase();
    const policy = readMockSettings().upload;
    if (file.size > policy.maxFileSizeMb * 1024 * 1024)
      return fail(413, 'FILE_TOO_LARGE', '文件超过上传上限');
    if (!policy.allowedMimeTypes.includes(mimeType)) {
      return fail(400, 'FILE_TYPE_NOT_ALLOWED', `不支持的文件类型：${mimeType}`);
    }
    const rawCategory = formData.get('category');
    const category =
      typeof rawCategory === 'string' && rawCategory.trim()
        ? rawCategory.trim()
        : mimeType.startsWith('image/')
          ? 'image'
          : 'document';
    const key = receiptKey(request, 'upload-file');
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const sha256 = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const fingerprint = JSON.stringify([file.name, mimeType, category, sha256]);
    const receipt = writeReceipts.get(key);
    if (receipt) {
      if (receipt.fingerprint !== fingerprint)
        return fail(409, 'OPERATION_CONTENT_CHANGED', '操作内容已变化');
      const original = filesStore.find((stored) => stored.id === receipt.resourceId);
      return original
        ? HttpResponse.json({ data: original }, { status: 201 })
        : fail(410, 'OPERATION_RESOURCE_REMOVED', '对应记录已删除');
    }
    const id = `file-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    const record: StoredFile = {
      id,
      storageDriver: 'local',
      originalName: file.name || 'untitled',
      mimeType,
      sizeBytes: file.size,
      sha256,
      category,
      uploaderId: scope.user?.id ?? null,
      uploaderName: scope.user?.displayName ?? '',
      url: `/api/files/${id}/content`,
      downloadUrl: `/api/files/${id}/content?download=1`,
      createdAt: nowIso(),
    };
    if (key) writeReceipts.set(key, { fingerprint, resourceId: id });
    fileBlobsStore.set(id, file);
    filesStore.unshift(record);
    return HttpResponse.json({ data: record }, { status: 201 });
  }),

  http.get('/api/files/:id/content', async ({ params, request }) => {
    const scope = await scopeForSession();
    if (!scope.session || scope.session.expiresAt <= Date.now())
      return fail(401, 'UNAUTHORIZED', '登录状态已失效');
    // AI modified: browser navigation can omit the context, while a fetched preview belongs to its requesting tab.
    const supplied = request.headers.get('X-Auth-Context');
    if (supplied !== null && supplied.trim() !== scope.session.authContext)
      return fail(409, 'AUTH_CONTEXT_MISMATCH', '登录状态已变化');
    if (!scope.owns(filesStore.find((file) => file.id === params.id)?.uploaderId))
      return scopeDenied();
    const record = filesStore.find((item) => item.id === params.id);
    if (!record) return fail(404, 'FILE_NOT_FOUND', '文件不存在');
    // AI modified: starter records serve real contents so desktop and mobile previews can open them.
    const fixture = record.id === 'file-starter-image' ? sampleImage : samplePdf;
    const blob = fileBlobsStore.get(record.id) ?? (await (await fetch(fixture)).blob());
    return new HttpResponse(blob, {
      status: 200,
      headers: {
        'Content-Type': record.mimeType,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }),

  http.delete('/api/files/:id', async ({ params, request }) => {
    const scope = await scopeForSession();
    if (!scope.owns(filesStore.find((file) => file.id === params.id)?.uploaderId))
      return scopeDenied();
    const denial = await mockAccess(request, 'File', 'manage');
    if (denial) return denial;
    const index = filesStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'FILE_NOT_FOUND', '文件不存在');
    filesStore.splice(index, 1);
    fileBlobsStore.delete(String(params.id));
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Departments ---

  http.get('/api/departments/tree', async ({ request }) => {
    const scope = await scopeForSession();
    const url = new URL(request.url);
    const includeDisabled =
      url.searchParams.get('includeDisabled') === '1' ||
      url.searchParams.get('includeDisabled') === 'true';
    return HttpResponse.json({ data: buildMockDepartmentTree(includeDisabled, scope) });
  }),

  http.get('/api/departments/:id/users', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'read');
    if (denial) return denial;
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);
    const deptId = String(params.id);
    const includeChildrenParam = url.searchParams.get('includeChildren');
    const includeChildren = includeChildrenParam !== '0' && includeChildrenParam !== 'false';
    const isAll = deptId === 'all';
    const isUnassigned = deptId === 'unassigned';
    const allowedDeptIds =
      isAll || isUnassigned
        ? null
        : includeChildren
          ? getMockDepartmentSubtreeIds([deptId])
          : new Set([deptId]);

    if (!isAll && !isUnassigned && !scope.inDept(deptId)) return scopeDenied();
    const filtered = usersStore.filter((user) => {
      if (!scope.owns(user.id)) return false;
      if (isUnassigned && user.departmentId !== null) return false;
      if (allowedDeptIds && (!user.departmentId || !allowedDeptIds.has(user.departmentId))) {
        return false;
      }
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

  http.post('/api/departments/members/transfer', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const userIds = Array.isArray(body.userIds)
      ? Array.from(new Set(body.userIds.filter((item): item is string => typeof item === 'string')))
      : [];
    if (!userIds.length) {
      return fail(400, 'VALIDATION_FAILED', '请选择至少一名成员');
    }
    const targetDepartmentId =
      typeof body.targetDepartmentId === 'string' && body.targetDepartmentId.trim()
        ? body.targetDepartmentId.trim()
        : null;
    if (scope.self || !scope.inDept(targetDepartmentId) || userIds.some((id) => !scope.owns(id)))
      return scopeDenied();
    const targetDept = targetDepartmentId
      ? departmentsStore.find((d) => d.id === targetDepartmentId)
      : null;
    if (targetDepartmentId && !targetDept) {
      return fail(400, 'DEPARTMENT_NOT_FOUND', '目标部门不存在');
    }
    let updatedCount = 0;
    for (let i = 0; i < usersStore.length; i += 1) {
      const current = usersStore[i];
      if (current && userIds.includes(current.id)) {
        usersStore[i] = {
          ...current,
          departmentId: targetDept?.id ?? null,
          departmentName: targetDept?.name ?? null,
          updatedAt: nowIso(),
        };
        updatedCount += 1;
      }
    }
    await saveDirectory();
    return HttpResponse.json(
      {
        data: {
          updatedCount,
          targetDepartmentId: targetDept?.id ?? null,
          targetDepartmentName: targetDept?.name ?? null,
        },
      },
      { status: 201 },
    );
  }),

  http.post('/api/departments', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const parentId =
      typeof body.parentId === 'string' && body.parentId.trim() ? body.parentId.trim() : null;
    const leaderUserId =
      typeof body.leaderUserId === 'string' && body.leaderUserId.trim()
        ? body.leaderUserId.trim()
        : null;
    if (scope.self || !scope.inDept(parentId) || (leaderUserId && !scope.owns(leaderUserId)))
      return scopeDenied();
    const leader = resolveMockLeader(leaderUserId);
    const leaderName = leader
      ? leader.displayName
      : typeof body.leaderName === 'string'
        ? body.leaderName.trim()
        : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const sortOrder = Number.isFinite(Number(body.sortOrder))
      ? Math.trunc(Number(body.sortOrder))
      : 0;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    if (departmentsStore.some((d) => d.code === code)) {
      return fail(409, 'DEPARTMENT_CODE_EXISTS', '部门编码已存在', { code: '部门编码已存在' });
    }
    const created: DepartmentRecord = {
      id: `dept-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      parentId,
      code,
      name,
      leaderUserId,
      leaderName,
      leader,
      sortOrder,
      enabled,
      description,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    departmentsStore.push(created);
    await saveDirectory();
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/departments/:id/reorder', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const target = departmentsStore.find((d) => d.id === params.id);
    if (!target) return fail(404, 'DEPARTMENT_NOT_FOUND', '部门不存在');
    const body = (await request.json()) as Record<string, unknown>;
    const direction = body.direction;
    if (direction !== 'up' && direction !== 'down') {
      return fail(400, 'VALIDATION_FAILED', '排序方向仅支持 up 或 down');
    }
    const siblings = departmentsStore
      .filter((d) => d.parentId === target.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
    if (scope.self || !scope.inDept(target.id) || siblings.some((d) => !scope.inDept(d.id)))
      return scopeDenied();
    const idx = siblings.findIndex((d) => d.id === target.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx !== -1 && swapIdx >= 0 && swapIdx < siblings.length) {
      const reordered = [...siblings];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved!);
      reordered.forEach((dept, orderIndex) => {
        const storeIdx = departmentsStore.findIndex((item) => item.id === dept.id);
        if (storeIdx !== -1) {
          departmentsStore[storeIdx] = {
            ...departmentsStore[storeIdx]!,
            sortOrder: (orderIndex + 1) * 10,
            updatedAt: nowIso(),
          };
        }
      });
    }
    await saveDirectory();
    const refreshed = departmentsStore.find((d) => d.id === target.id)!;
    return HttpResponse.json({
      data: { ...refreshed, leader: resolveMockLeader(refreshed.leaderUserId) },
    });
  }),

  http.patch('/api/departments/:id', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const index = departmentsStore.findIndex((d) => d.id === params.id);
    if (index === -1) return fail(404, 'DEPARTMENT_NOT_FOUND', '部门不存在');
    const current = departmentsStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const parentId =
      body.parentId === undefined
        ? current.parentId
        : typeof body.parentId === 'string' && body.parentId.trim()
          ? body.parentId.trim()
          : null;
    if (parentId) {
      const subtree = getMockDepartmentSubtreeIds([current.id]);
      if (subtree.has(parentId)) {
        return fail(400, 'DEPARTMENT_CYCLE_FORBIDDEN', '不能将上级部门设置为自身或子部门');
      }
    }
    const hasLeaderUserId = 'leaderUserId' in body;
    const leaderUserId = hasLeaderUserId
      ? typeof body.leaderUserId === 'string' && body.leaderUserId.trim()
        ? body.leaderUserId.trim()
        : null
      : (current.leaderUserId ?? null);
    if (
      scope.self ||
      !scope.inDept(current.id) ||
      (leaderUserId && !scope.owns(leaderUserId)) ||
      (parentId !== current.parentId &&
        (!scope.inDept(parentId) ||
          [...getMockDepartmentSubtreeIds([current.id])].some((id) => !scope.inDept(id))))
    )
      return scopeDenied();
    const leader = resolveMockLeader(leaderUserId);
    const leaderName = hasLeaderUserId
      ? (leader?.displayName ?? '')
      : typeof body.leaderName === 'string'
        ? body.leaderName.trim()
        : current.leaderName;

    const updated: DepartmentRecord = {
      ...current,
      parentId,
      name: typeof body.name === 'string' ? body.name.trim() : current.name,
      leaderUserId,
      leaderName,
      leader,
      description:
        typeof body.description === 'string' ? body.description.trim() : current.description,
      sortOrder: Number.isFinite(Number(body.sortOrder))
        ? Math.trunc(Number(body.sortOrder))
        : current.sortOrder,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      updatedAt: nowIso(),
    };
    departmentsStore[index] = updated;
    for (let i = 0; i < usersStore.length; i += 1) {
      if (usersStore[i]?.departmentId === updated.id) {
        usersStore[i] = { ...usersStore[i]!, departmentName: updated.name };
      }
    }
    await saveDirectory();
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/departments/:id', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const index = departmentsStore.findIndex((d) => d.id === params.id);
    if (index === -1) return fail(404, 'DEPARTMENT_NOT_FOUND', '部门不存在');
    const target = departmentsStore[index]!;
    if (scope.self || !scope.inDept(target.id)) return scopeDenied();
    if (departmentsStore.some((d) => d.parentId === target.id)) {
      return fail(409, 'DEPARTMENT_HAS_CHILDREN', '该部门下仍有子部门，请先移除子部门后再删除');
    }
    if (usersStore.some((u) => u.departmentId === target.id)) {
      return fail(409, 'DEPARTMENT_IN_USE', '该部门仍有关联用户，请先调整用户部门后再删除');
    }
    departmentsStore.splice(index, 1);
    await saveDirectory();
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Personal Activity ---

  http.get('/api/auth/activity', ({ request }) => {
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 10) || 10),
    );
    const records = auditLogsStore.filter((item) => item.actorUserId === 'admin');
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: records.slice(start, start + pageSize),
        total: records.length,
      },
    });
  }),
];
