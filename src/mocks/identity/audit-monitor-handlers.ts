import { loginEvents } from './login-security';
import { accessSessionServer } from '../auth/mock-store';
import { csvCell } from '@/components/table/table-csv';
import { mockAccess, readMockSettings } from './settings';
import { http, HttpResponse } from 'msw/http';
import {
  nowIso,
  departmentsStore,
  filesStore,
  listDemoSessions,
  rolesStore,
  usersStore,
  fail,
  auditLogsStore,
  scopeForSession,
} from './state';

export const auditMonitorHandlers = [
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
            activeSessions: (await accessSessionServer(listDemoSessions)).length,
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
];
