import { z } from 'zod';
import type { ToolContext } from './context';

const paging = { page: z.int().min(1).default(1), pageSize: z.int().min(1).max(50).default(20) };
const keyword = z.string().trim().optional();
const enabledOnly = z.boolean().optional();
const id = z.string().trim().min(1);

export function registerDomainTools({ expose, read, queryRuntime }: ToolContext) {
  function query<S extends z.ZodObject>(
    page: string,
    name: string,
    description: string,
    schema: S,
    prepare: (
      input: z.output<S>,
      context: string,
    ) => Promise<{
      prefix: readonly unknown[];
      request: (signal: AbortSignal) => Promise<unknown>;
    }>,
  ) {
    expose(page, {
      name: 'gvueter_' + name,
      description,
      inputSchema: schema,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      async execute(input, { signal }) {
        const context = queryRuntime.identity.value?.context ?? '';
        const { prefix, request } = await prepare(input, context);
        return read([...prefix, 'webmcp', name, input], signal, request);
      },
    });
  }
  query(
    'home',
    'get_dashboard_overview',
    'Read the dashboard activity and distribution for a period in days.',
    z.strictObject({ days: z.union([z.literal(7), z.literal(30)]).default(7) }),
    async (input, context) => {
      const { dashboardQueryKeys, getDashboardOverview } = await import('@/api/dashboard');
      return {
        prefix: dashboardQueryKeys.overview(context),
        request: (signal) => getDashboardOverview(input.days, signal),
      };
    },
  );
  query(
    'notifications',
    'list_notifications',
    'Search my notifications by status, category or keyword.',
    z.strictObject({
      ...paging,
      keyword,
      status: z.enum(['all', 'unread', 'read']).optional(),
      category: keyword,
    }),
    async (input, context) => {
      const { notificationQueryKeys, listMyNotifications } = await import('@/api/notifications');
      return {
        prefix: notificationQueryKeys.list(context),
        request: (signal) => listMyNotifications(input, signal),
      };
    },
  );
  query(
    'notifications',
    'get_unread_notification_count',
    'Count my unread notifications.',
    z.strictObject({}),
    async (_input, context) => {
      const { notificationQueryKeys, getUnreadNotificationCount } =
        await import('@/api/notifications');
      return {
        prefix: notificationQueryKeys.unreadCount(context),
        request: (signal) => getUnreadNotificationCount(signal),
      };
    },
  );
  query(
    'users',
    'list_users',
    'Search user accounts by role, department, keyword or enabled status.',
    z.strictObject({
      ...paging,
      keyword,
      enabledOnly,
      roleId: id.optional(),
      departmentId: id.optional(),
    }),
    async (input, context) => {
      const { usersQueryKeys, listUsers } = await import('@/api/users');
      return {
        prefix: usersQueryKeys.list(context),
        request: (signal) => listUsers(input, signal),
      };
    },
  );
  query(
    'users',
    'get_user',
    'Read one user account by ID.',
    z.strictObject({ id }),
    async (input, context) => {
      const { usersQueryKeys, getUser } = await import('@/api/users');
      return {
        prefix: usersQueryKeys.list(context),
        request: (signal) => getUser(input.id, signal),
      };
    },
  );
  query(
    'roles',
    'list_roles',
    'List roles matching a keyword.',
    z.strictObject({ ...paging, keyword }),
    async (input, context) => {
      const { rolesQueryKeys, listRoles } = await import('@/api/roles');
      return {
        prefix: rolesQueryKeys.list(context),
        request: (signal) => listRoles(input, signal),
      };
    },
  );
  query(
    'departments',
    'list_departments',
    'Read the department tree.',
    z.strictObject({ includeDisabled: z.boolean().optional() }),
    async (input, context) => {
      const { departmentsQueryKeys, listDepartmentTree } = await import('@/api/departments');
      return {
        prefix: departmentsQueryKeys.tree(context),
        request: (signal) => listDepartmentTree(input, signal),
      };
    },
  );
  query(
    'departments',
    'list_department_members',
    'Search the members of a department and optionally its subdepartments.',
    z.strictObject({
      ...paging,
      departmentId: id,
      keyword,
      includeChildren: z.boolean().optional(),
    }),
    async (input, context) => {
      const { departmentsQueryKeys, listDepartmentMembers } = await import('@/api/departments');
      return {
        prefix: departmentsQueryKeys.members(context),
        request: (signal) => listDepartmentMembers(input.departmentId, input, signal),
      };
    },
  );
  query(
    'audit-logs',
    'list_audit_logs',
    'Search the audit log by date, keyword, action or outcome.',
    z.strictObject({
      ...paging,
      keyword,
      action: keyword,
      status: z.enum(['success', 'failure']).optional(),
      dateFrom: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional(),
      dateTo: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional(),
    }),
    async (input, context) => {
      const { auditLogQueryKeys, listAuditLogs } = await import('@/api/audit-logs');
      return {
        prefix: auditLogQueryKeys.list(context),
        request: async (signal) => {
          const logs = await listAuditLogs(input, signal);
          // AI modified: arbitrary audit detail and target identifiers may contain session material.
          return {
            total: logs.total,
            records: logs.records.map(
              ({ id, actorUsername, actorDisplayName, action, targetType, status, createdAt }) => ({
                id,
                actorUsername,
                actorDisplayName,
                action,
                targetType,
                status,
                createdAt,
              }),
            ),
          };
        },
      };
    },
  );
  query(
    'sessions',
    'list_sessions',
    'List active account sessions and their activity.',
    z.strictObject({ ...paging, keyword }),
    async (input, context) => {
      const { sessionsQueryKeys, listAdminSessions } = await import('@/api/sessions');
      return {
        prefix: sessionsQueryKeys.list(context),
        request: async (signal) => {
          const sessions = await listAdminSessions(input, signal);
          return {
            total: sessions.total,
            records: sessions.records.map(
              ({
                username,
                displayName,
                roleName,
                current,
                lastActiveAt,
                createdAt,
                idleExpiresAt,
                absoluteExpiresAt,
              }) => ({
                username,
                displayName,
                roleName,
                current,
                lastActiveAt,
                createdAt,
                idleExpiresAt,
                absoluteExpiresAt,
              }),
            ),
          };
        },
      };
    },
  );
  query(
    'dicts',
    'list_dict_types',
    'List dictionary types.',
    z.strictObject({ keyword, enabledOnly }),
    async (input, context) => {
      const { dictsQueryKeys, listDictTypes } = await import('@/api/dicts');
      return {
        prefix: dictsQueryKeys.types(context),
        request: (signal) => listDictTypes(input, signal),
      };
    },
  );
  query(
    'dicts',
    'list_dict_items',
    'Search entries within a dictionary type.',
    z.strictObject({ ...paging, dictTypeId: id, keyword, enabledOnly }),
    async (input, context) => {
      const { dictsQueryKeys, listDictItems } = await import('@/api/dicts');
      return {
        prefix: dictsQueryKeys.items(context),
        request: (signal) => listDictItems(input, signal),
      };
    },
  );
  query(
    'jobs',
    'list_scheduled_jobs',
    'Read the schedules and last status of maintenance jobs.',
    z.strictObject({}),
    async (_input, context) => {
      const { jobsQueryKeys, listScheduledJobs } = await import('@/api/jobs');
      return {
        prefix: jobsQueryKeys.list(context),
        request: (signal) => listScheduledJobs(signal),
      };
    },
  );
  query(
    'monitor',
    'get_system_monitor',
    'Read current system health and resource usage.',
    z.strictObject({}),
    async (_input, context) => {
      const { monitorQueryKeys, getSystemMonitor } = await import('@/api/monitor');
      return {
        prefix: monitorQueryKeys.snapshot(context),
        request: (signal) => getSystemMonitor(signal),
      };
    },
  );
}
