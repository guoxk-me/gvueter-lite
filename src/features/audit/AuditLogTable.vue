<script setup lang="ts">
import { PageContainer } from '@/components/layout';

import { formatDateTime } from '@/utils';

import { LoaderCircle } from '@lucide/vue';
import { listFailedLogins, securityQueryKeys } from '@/api/security';
import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DataTable,
  type DataTableColumn,
  type TableQuery,
  type TableRequest,
} from '@/components/table';
import type { FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import {
  auditLogQueryKeys,
  AUDIT_ACTIONS,
  listAuditLogs,
  exportAuditLogs,
  type AuditLogRecord,
  type AuditStatus,
} from '@/api/audit-logs';

const props = defineProps<{ failedLogins?: boolean }>();
interface AuditLogSearch {
  keyword: string;
  action: string | null;
  status: AuditStatus | null;
  dateRange: string;
}

const { t } = useAppI18n();
const runtime = useQueryRuntime();

const actionLabel = (action: string): string => {
  const key = `pages.system.auditLogs.actions.${action}`;
  const translated = t(key);
  return translated === key ? action : translated;
};

const actionOptions = computed(() =>
  AUDIT_ACTIONS.map((action) => ({
    label: actionLabel(action),
    value: action,
  })),
);

const statusOptions = computed(() => [
  { label: t('pages.system.auditLogs.statusSuccess'), value: 'success' as const },
  { label: t('pages.system.auditLogs.statusFailure'), value: 'failure' as const },
]);

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.auditLogs.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.auditLogs.search.keywordPlaceholder') },
      },
      {
        name: 'action',
        label: t('pages.system.auditLogs.search.action'),
        control: 'select',
        props: {
          options: actionOptions.value,
          placeholder: t('pages.system.auditLogs.search.actionPlaceholder'),
          nullable: true,
        },
      },
      {
        name: 'status',
        label: t('pages.system.auditLogs.search.status'),
        control: 'select',
        props: {
          options: statusOptions.value,
          placeholder: t('pages.system.auditLogs.search.statusPlaceholder'),
          nullable: true,
        },
      },
      {
        name: 'dateRange',
        label: t('pages.system.auditLogs.search.dateRange'),
        control: 'date-range',
      },
    ] as const satisfies readonly FormField<AuditLogSearch>[],
);

const searchDefaults: AuditLogSearch = {
  keyword: '',
  action: null,
  status: null,
  dateRange: '',
};

const columns = computed<readonly DataTableColumn<AuditLogRecord>[]>(() => [
  {
    id: 'createdAt',
    title: t('pages.system.auditLogs.columns.time'),
    field: 'createdAt',
    width: 165,
    exportValue: (row) => formatDateTime(row.createdAt, undefined, 'second'),
  },
  {
    id: 'actor',
    title: t('pages.system.auditLogs.columns.actor'),
    field: 'actorUsername',
    minWidth: 165,
    exportValue: (row) =>
      row.actorDisplayName ? `${row.actorDisplayName} (${row.actorUsername})` : row.actorUsername,
  },
  {
    id: 'action',
    title: t('pages.system.auditLogs.columns.action'),
    field: 'action',
    width: 145,
    exportValue: (row) => actionLabel(row.action),
  },
  {
    id: 'target',
    title: t('pages.system.auditLogs.columns.target'),
    field: 'targetLabel',
    minWidth: 185,
    exportValue: (row) => `${row.targetType}: ${row.targetLabel || row.targetId || '—'}`,
  },
  {
    id: 'status',
    title: t('pages.system.auditLogs.columns.status'),
    field: 'status',
    width: 100,
    exportValue: (row) =>
      row.status === 'success'
        ? t('pages.system.auditLogs.statusSuccess')
        : t('pages.system.auditLogs.statusFailure'),
  },
  {
    id: 'ipAddress',
    title: t('pages.system.auditLogs.columns.ipAddress'),
    field: 'ipAddress',
    width: 135,
    emptyText: '—',
  },
]);

function parseDateRange(raw: string): { dateFrom?: string; dateTo?: string } {
  // AI modified: the range picker submits calendar dates with the shared range separator.
  const [start, end] = raw.split(' 至 ');
  if (!start || !end) return {};
  return {
    dateFrom: new Date(`${start}T00:00:00`).toISOString(),
    dateTo: new Date(`${end}T23:59:59.999`).toISOString(),
  };
}

const pendingExport = shallowRef<AbortController | null>(null);
function cancelExport() {
  pendingExport.value?.abort();
  pendingExport.value = null;
}
onScopeDispose(cancelExport);
watch(runtime.generation, cancelExport, { flush: 'sync' });

async function downloadAuditCsv(search: AuditLogSearch) {
  if (pendingExport.value) return;
  const controller = new AbortController();
  pendingExport.value = controller;
  try {
    const response = await exportAuditLogs(
      {
        keyword: search.keyword.trim() || undefined,
        action: search.action ?? undefined,
        status: search.status ?? undefined,
        ...parseDateRange(search.dateRange),
      },
      controller.signal,
    );
    if (controller.signal.aborted) return;
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.download = 'audit-logs.csv';
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (response.headers['x-export-truncated'] === 'true')
      toast.info(t('pages.system.auditLogs.exportTruncated'));
    await runtime.client.invalidateQueries({
      queryKey: auditLogQueryKeys.list(runtime.identity.value?.context),
    });
  } catch (error) {
    if (!controller.signal.aborted)
      toast.error(
        error instanceof Error ? error.message : t('pages.system.auditLogs.exportFailed'),
      );
  } finally {
    if (pendingExport.value === controller) pendingExport.value = null;
  }
}
const query = (request: TableRequest<AuditLogSearch, undefined>): TableQuery<AuditLogRecord> => {
  const { dateFrom, dateTo } = parseDateRange(request.search.dateRange);
  return {
    queryKey: [
      ...(props.failedLogins
        ? securityQueryKeys.failures(runtime.identity.value?.context)
        : auditLogQueryKeys.list(runtime.identity.value?.context)),
      request.search.keyword.trim(),
      request.search.action ?? '',
      request.search.status ?? '',
      dateFrom ?? '',
      dateTo ?? '',
      request.page,
      request.pageSize,
    ],
    queryFn: async ({ signal }) => {
      const result = await (props.failedLogins ? listFailedLogins : listAuditLogs)(
        {
          keyword: request.search.keyword,
          action: request.search.action ?? undefined,
          status: request.search.status ?? undefined,
          dateFrom,
          dateTo,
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
  };
};

function formatDetail(detail: Record<string, unknown>): string {
  if (!detail || Object.keys(detail).length === 0) return '{}';
  return JSON.stringify(detail, null, 2);
}
</script>

<template>
  <PageContainer as="div">
    <DataTable
      fill-height
      expandable
      class="min-w-0 rounded-xl bg-card text-[13px]"
      :table-id="props.failedLogins ? 'system-login-failures' : 'system-audit-logs'"
      :label="
        t(props.failedLogins ? 'pages.system.loginSecurity.detail' : 'pages.system.auditLogs.title')
      "
      :query="query"
      :columns="columns"
      :search-fields="
        props.failedLogins
          ? searchFields.filter((f) => f.name === 'keyword' || f.name === 'dateRange')
          : searchFields
      "
      :search-defaults="searchDefaults"
      search-summary
      :page-size="20"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar="{ search, isFetching, error }">
        <div class="flex min-w-0 flex-1 items-center justify-between gap-3 max-md:basis-full">
          <p class="shrink-0 text-sm font-semibold">
            {{
              t(
                props.failedLogins
                  ? 'pages.system.loginSecurity.detail'
                  : 'pages.system.auditLogs.title',
              )
            }}
          </p>
          <Button
            v-if="!props.failedLogins"
            size="sm"
            variant="outline"
            :disabled="!!pendingExport || isFetching || !!error"
            @click="downloadAuditCsv(search)"
            ><LoaderCircle v-if="pendingExport" class="size-4 animate-spin" aria-hidden="true" />{{
              t(
                pendingExport
                  ? 'common.managementFeedback.exporting'
                  : 'pages.system.auditLogs.exportCsv',
              )
            }}</Button
          >
        </div>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="font-mono text-xs text-muted-foreground">{{
          formatDateTime(row.createdAt, undefined, 'second')
        }}</span>
      </template>

      <template #cell-actor="{ row }">
        <div class="min-w-0">
          <p class="truncate font-medium text-foreground">
            {{ row.actorDisplayName || row.actorUsername }}
          </p>
          <p class="mt-0.5 truncate font-mono text-xs text-muted-foreground">
            {{ row.actorUsername }}
          </p>
        </div>
      </template>

      <template #cell-action="{ row }">
        <Badge variant="secondary" class="font-normal">
          {{ actionLabel(row.action) }}
        </Badge>
      </template>

      <template #cell-target="{ row }">
        <div class="min-w-0">
          <p class="truncate text-foreground">{{ row.targetLabel || row.targetId || '—' }}</p>
          <p class="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
            {{ row.targetType }}
          </p>
        </div>
      </template>

      <template #cell-status="{ row }">
        <span
          class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium"
          :class="
            row.status === 'success'
              ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-destructive/10 text-destructive'
          "
        >
          <span
            class="size-1.5 rounded-full"
            :class="
              row.status === 'success' ? 'bg-[#3c9a6c] dark:bg-emerald-400' : 'bg-destructive'
            "
            aria-hidden="true"
          />
          {{
            row.status === 'success'
              ? t('pages.system.auditLogs.statusSuccess')
              : t('pages.system.auditLogs.statusFailure')
          }}
        </span>
      </template>

      <template #cell-ipAddress="{ row }">
        <span class="font-mono text-xs text-muted-foreground">{{ row.ipAddress || '—' }}</span>
      </template>

      <template #row-detail="{ row }">
        <div class="grid grid-cols-1 gap-4 rounded-lg bg-muted/40 p-4 text-xs md:grid-cols-2">
          <dl class="space-y-2">
            <div>
              <dt class="text-muted-foreground">
                {{ t('pages.system.auditLogs.detail.targetId') }}
              </dt>
              <dd class="mt-0.5 font-mono text-foreground">{{ row.targetId || '—' }}</dd>
            </div>
            <div>
              <dt class="text-muted-foreground">
                {{ t('pages.system.auditLogs.detail.userAgent') }}
              </dt>
              <dd class="mt-0.5 break-all text-foreground">{{ row.userAgent || '—' }}</dd>
            </div>
          </dl>
          <div>
            <p class="text-muted-foreground">{{ t('pages.system.auditLogs.detail.payload') }}</p>
            <pre
              class="mt-1.5 max-h-40 overflow-auto rounded-md border border-border/60 bg-background p-2.5 font-mono text-[11px] leading-4 text-foreground"
              >{{ formatDetail(row.detail) }}</pre>
          </div>
        </div>
      </template>
    </DataTable>
  </PageContainer>
</template>
