<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { toast } from 'vue-sonner';
import { Laptop, Shield, Smartphone } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type DataTableHandle,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import type { FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { useQueryRuntime } from '@/query/runtime';
import { listAdminSessions, revokeAdminSession, type AdminSession } from '@/api/sessions';

interface SessionSearch {
  keyword: string;
}

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();
const tableRef = useTemplateRef<DataTableHandle<AdminSession>>('tableRef');

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.sessions.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.sessions.search.keywordPlaceholder') },
      },
    ] as const satisfies readonly FormField<SessionSearch>[],
);

const searchDefaults: SessionSearch = {
  keyword: '',
};

const columns = computed<readonly DataTableColumn<AdminSession>[]>(() => [
  {
    id: 'user',
    title: t('pages.system.sessions.columns.user'),
    field: 'displayName',
    minWidth: 170,
    exportValue: (row) => `${row.displayName} (${row.username})`,
  },
  {
    id: 'role',
    title: t('pages.system.sessions.columns.role'),
    field: 'roleName',
    width: 130,
  },
  {
    id: 'device',
    title: t('pages.system.sessions.columns.device'),
    field: 'userAgent',
    minWidth: 220,
    exportValue: (row) => summarizeUserAgent(row.userAgent),
  },
  {
    id: 'ipAddress',
    title: t('pages.system.sessions.columns.ipAddress'),
    field: 'ipAddress',
    width: 140,
    emptyText: '—',
  },
  {
    id: 'lastActiveAt',
    title: t('pages.system.sessions.columns.lastActiveAt'),
    field: 'lastActiveAt',
    width: 155,
    exportValue: (row) => formatDateTime(row.lastActiveAt),
  },
  {
    id: 'idleExpiresAt',
    title: t('pages.system.sessions.columns.expiresAt'),
    field: 'idleExpiresAt',
    width: 155,
    exportValue: (row) => formatDateTime(row.idleExpiresAt),
  },
  {
    id: 'actions',
    title: t('pages.system.sessions.columns.actions'),
    width: 120,
    fixed: 'right',
    exportable: false,
  },
]);

const query = (request: TableRequest<SessionSearch, undefined>): TableQuery<AdminSession> => ({
  queryKey: [
    runtime.identity.value?.context ?? '',
    'system-sessions',
    request.search.keyword.trim(),
    request.page,
    request.pageSize,
  ],
  queryFn: async ({ signal }) => {
    const result = await listAdminSessions(
      {
        keyword: request.search.keyword,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    );
    return {
      records: result.records,
      total: result.total,
    };
  },
});

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isMobileAgent(ua: string): boolean {
  return /iphone|ipad|android|mobile/i.test(ua);
}

function summarizeUserAgent(ua: string): string {
  if (!ua) return t('pages.home.sessions.unknownDevice');
  const os = /mac os x/i.test(ua)
    ? 'macOS'
    : /windows/i.test(ua)
      ? 'Windows'
      : /iphone|ipad/i.test(ua)
        ? 'iOS'
        : /android/i.test(ua)
          ? 'Android'
          : /linux/i.test(ua)
            ? 'Linux'
            : '';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome\//i.test(ua)
      ? 'Chrome'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /safari\//i.test(ua)
          ? 'Safari'
          : '';
  const parts = [os, browser].filter(Boolean);
  return parts.length ? parts.join(' · ') : ua.slice(0, 48);
}

async function invalidateSessions() {
  const ctx = runtime.identity.value?.context ?? '';
  await Promise.all([
    runtime.client.invalidateQueries({ queryKey: [ctx, 'system-sessions'] }),
    runtime.client.invalidateQueries({ queryKey: [ctx, 'dashboard-sessions'] }),
  ]);
  await tableRef.value?.refresh();
}

function rowActions(row: AdminSession): readonly TableRowAction[] {
  return [
    {
      id: 'revoke',
      label: t('pages.system.sessions.actions.revoke'),
      variant: 'destructive',
      confirm: {
        title: row.current
          ? t('pages.system.sessions.confirm.revokeSelfTitle')
          : t('pages.system.sessions.confirm.revokeTitle'),
        description: row.current
          ? t('pages.system.sessions.confirm.revokeSelfDescription')
          : t('pages.system.sessions.confirm.revokeDescription', {
              name: row.displayName,
              device: summarizeUserAgent(row.userAgent),
            }),
        confirmLabel: t('pages.system.sessions.actions.revoke'),
      },
      onClick: async () => {
        await revokeAdminSession(row.id);
        if (row.current) {
          await session.restore(true);
          return;
        }
        await invalidateSessions();
        toast.success(t('pages.system.sessions.messages.revoked'));
      },
    },
  ];
}
</script>

<template>
  <div class="mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-4">
    <DataTable
      ref="tableRef"
      fill-height
      class="min-w-0 rounded-xl bg-card text-[13px]"
      table-id="system-sessions"
      :label="t('pages.system.sessions.title')"
      :query="query"
      :columns="columns"
      :search-fields="searchFields"
      :search-defaults="searchDefaults"
      search-summary
      :page-size="20"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar>
        <div class="flex min-w-0 flex-1 items-center justify-between gap-3 max-md:basis-full">
          <p class="shrink-0 text-sm font-semibold">{{ t('pages.system.sessions.title') }}</p>
        </div>
      </template>

      <template #cell-user="{ row }">
        <div class="min-w-0">
          <p class="truncate font-medium text-foreground">{{ row.displayName }}</p>
          <p class="mt-0.5 truncate font-mono text-xs text-muted-foreground">{{ row.username }}</p>
        </div>
      </template>

      <template #cell-role="{ row }">
        <Badge :variant="row.isSuperAdmin ? 'default' : 'secondary'" class="gap-1">
          <Shield v-if="row.isSuperAdmin" :size="12" aria-hidden="true" />
          {{ row.roleName }}
        </Badge>
      </template>

      <template #cell-device="{ row }">
        <div class="flex min-w-0 items-center gap-2">
          <Smartphone
            v-if="isMobileAgent(row.userAgent)"
            :size="15"
            class="shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <Laptop v-else :size="15" class="shrink-0 text-muted-foreground" aria-hidden="true" />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="truncate text-foreground">{{ summarizeUserAgent(row.userAgent) }}</span>
              <Badge v-if="row.current" variant="default" class="text-[11px]">
                {{ t('pages.home.sessions.currentBadge') }}
              </Badge>
              <Badge v-if="row.remember" variant="outline" class="text-[11px]">
                {{ t('pages.home.sessions.rememberBadge') }}
              </Badge>
            </div>
          </div>
        </div>
      </template>

      <template #cell-ipAddress="{ row }">
        <span class="font-mono text-xs text-muted-foreground">{{ row.ipAddress || '—' }}</span>
      </template>

      <template #cell-lastActiveAt="{ row }">
        <span class="text-xs text-muted-foreground">{{ formatDateTime(row.lastActiveAt) }}</span>
      </template>

      <template #cell-idleExpiresAt="{ row }">
        <span class="text-xs text-muted-foreground">{{ formatDateTime(row.idleExpiresAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <TableRowActions :actions="rowActions(row)" :row-label="row.displayName" />
      </template>
    </DataTable>
  </div>
</template>
