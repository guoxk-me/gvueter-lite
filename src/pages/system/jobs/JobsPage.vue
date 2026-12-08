<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type TableRowAction,
  type TableQuery,
} from '@/components/table';
import { PageContainer } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import { jobsQueryKeys, listScheduledJobs, runScheduledJob, type ScheduledJob } from '@/api/jobs';
import { formatDateTime } from '@/utils';
import JobEditDrawer from './JobEditDrawer.vue';
import JobRunsDrawer from './JobRunsDrawer.vue';

const { t, locale } = useAppI18n(),
  runtime = useQueryRuntime();
const context = computed(() => runtime.identity.value?.context ?? '');
const edited = shallowRef<ScheduledJob | null>(null),
  history = shallowRef<ScheduledJob | null>(null);
const editOpen = shallowRef(false),
  historyOpen = shallowRef(false);
const label = (key: string) => t('pages.system.jobs.' + key);
const columns = computed<readonly DataTableColumn<ScheduledJob>[]>(() => [
  // AI modified: CSV readers need the task identifier and its enabled state alongside its schedule.
  {
    id: 'job',
    title: label('job'),
    minWidth: 220,
    exportValue: (job) => label(job.code) + ' (' + job.code + ')',
  },
  { id: 'cronExpression', field: 'cronExpression', title: label('cron'), minWidth: 130 },
  {
    id: 'enabled',
    title: label('enabled'),
    exportValue: (job) => label(job.enabled ? 'enabled' : 'paused'),
  },
  { id: 'retention', title: label('retention'), read: (j) => j.payload.retentionDays },
  {
    id: 'next',
    title: label('next'),
    minWidth: 160,
    read: (j) => formatDateTime(j.nextRunAt, locale.value),
  },
  {
    id: 'last',
    title: label('last'),
    read: (j) => formatDateTime(j.lastRunAt, locale.value),
    minWidth: 160,
  },
  { id: 'status', title: label('status'), read: (j) => label(j.lastStatus ?? 'never') },
  { id: 'duration', title: label('duration'), field: 'lastDurationMs' },
  {
    id: 'summary',
    title: label('summary'),
    read: (j) =>
      j.lastStatus === 'success'
        ? t('pages.system.jobs.removed', { count: j.lastSummary ?? 0 })
        : j.lastSummary
          ? label(j.lastSummary)
          : '—',
  },
  { id: 'actions', title: label('actions'), fixed: 'right', width: 245, exportable: false },
]);
const query = (): TableQuery<ScheduledJob> => ({
  queryKey: jobsQueryKeys.list(context.value),
  queryFn: async ({ signal }) => {
    const records = await listScheduledJobs(signal);
    return { records, total: records.length };
  },
});
function rowActions(job: ScheduledJob): TableRowAction[] {
  return [
    {
      id: 'edit',
      label: label('edit'),
      onClick: () => {
        edited.value = job;
        editOpen.value = true;
      },
    },
    {
      id: 'run',
      label: label('run'),
      confirm: {
        title: label('confirm'),
        description: t('pages.system.jobs.confirmText', {
          name: label(job.code),
          days: job.payload.retentionDays,
        }),
        confirmLabel: label('run'),
      },
      onClick: async () => {
        const key = context.value;
        const run = await runScheduledJob(job.id);
        // AI modified: an old session's completion only invalidates that session's queries.
        await runtime.client.invalidateQueries({ queryKey: jobsQueryKeys.all(key) });
        if (context.value !== key) return;
        if (run.status === 'success')
          toast.success(t('pages.system.jobs.done', { count: run.resultJson?.removed ?? 0 }));
        else toast.error(label('failed'));
      },
    },
    {
      id: 'history',
      label: label('history'),
      onClick: () => {
        history.value = job;
        historyOpen.value = true;
      },
    },
  ];
}
</script>
<template>
  <PageContainer layout="table">
    <DataTable
      fill-height
      table-id="system-jobs"
      error-role="alert"
      :label="label('title')"
      :columns="columns"
      :query="query"
    >
      <template #toolbar>
        <span class="font-semibold">{{ label('title') }}</span>
      </template>
      <template #cell-job="{ row }">
        <span class="font-medium">{{ label(row.code) }}</span>
        <p class="font-mono text-xs text-muted-foreground">{{ row.code }}</p>
      </template>
      <template #cell-cronExpression="{ row }">
        <span class="font-mono">{{ row.cronExpression }}</span>
      </template>
      <template #cell-enabled="{ row }">
        <Badge :variant="row.enabled ? 'default' : 'secondary'">{{
          label(row.enabled ? 'enabled' : 'paused')
        }}</Badge>
      </template>
      <template #cell-actions="{ row }">
        <TableRowActions :row-label="label(row.code)" :actions="rowActions(row)" />
      </template>
    </DataTable>
    <JobEditDrawer v-if="edited" v-model:open="editOpen" :job="edited" />
    <JobRunsDrawer v-if="history" v-model:open="historyOpen" :job="history" />
  </PageContainer>
</template>
