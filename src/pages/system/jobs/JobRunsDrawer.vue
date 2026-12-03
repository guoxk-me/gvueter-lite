<script setup lang="ts">
import { computed } from 'vue';
import {
  DataTable,
  type TableQuery,
  type TableRequest,
  type DataTableColumn,
} from '@/components/table';
import type { FormField } from '@/components/form';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  jobsQueryKeys,
  listScheduledJobRuns,
  runStatuses,
  type JobRun,
  type ScheduledJob,
} from '@/api/jobs';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import { formatDateTime } from '@/utils';
const props = defineProps<{ job: ScheduledJob }>();
const open = defineModel<boolean>('open', { required: true });
const runtime = useQueryRuntime(),
  { t, locale } = useAppI18n();
const label = (s: string) => t('pages.system.jobs.' + s);
type Filters = { status: JobRun['status'] | 'all'; triggerType: JobRun['triggerType'] | 'all' };
const defaults: Filters = { status: 'all', triggerType: 'all' };
const options = (keys: readonly string[]) =>
  keys.map((value) => ({ value, label: value === 'all' ? t('common.all') : label(value) }));
const fields = computed(
  () =>
    [
      {
        name: 'status',
        label: label('status'),
        control: 'select',
        props: { options: options(['all', ...runStatuses]) },
      },
      {
        name: 'triggerType',
        label: label('trigger'),
        control: 'select',
        props: { options: options(['all', 'schedule', 'manual']) },
      },
    ] as const satisfies readonly FormField<Filters>[],
);
const columns = computed<readonly DataTableColumn<JobRun>[]>(() => [
  {
    id: 'started',
    title: label('started'),
    read: (r) => formatDateTime(r.startedAt, locale.value, 'second'),
    minWidth: 175,
  },
  { id: 'status', title: label('status'), read: (r) => label(r.status) },
  { id: 'trigger', title: label('trigger'), read: (r) => label(r.triggerType) },
  { id: 'actor', title: label('actor'), field: 'triggeredByUsername' },
  { id: 'duration', title: label('duration'), field: 'durationMs' },
  {
    id: 'result',
    title: label('result'),
    minWidth: 140,
    read: (r) =>
      r.resultJson
        ? t('pages.system.jobs.removed', { count: r.resultJson.removed })
        : label(r.errorMessage ?? 'pending'),
  },
]);
function query({ search, page, pageSize }: TableRequest<Filters, undefined>): TableQuery<JobRun> {
  const id = props.job.id;
  const filters = {
    page,
    pageSize,
    status: search.status === 'all' ? undefined : search.status,
    triggerType: search.triggerType === 'all' ? undefined : search.triggerType,
  };
  return {
    queryKey: [...jobsQueryKeys.runs(runtime.identity.value?.context ?? '', id), filters],
    queryFn: ({ signal }) => listScheduledJobRuns(id, filters, signal),
  };
}
</script>
<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full overflow-auto sm:max-w-3xl">
      <SheetHeader>
        <SheetTitle>{{ label('history') }}</SheetTitle>
        <SheetDescription>{{ label(job.code) }}</SheetDescription>
      </SheetHeader>
      <DataTable
        :key="job.id"
        table-id="system-job-history"
        error-role="alert"
        :label="label('history')"
        :query-enabled="open"
        :query="query"
        :columns="columns"
        :search-fields="fields"
        :search-defaults="defaults"
        class="m-4"
      />
    </SheetContent>
  </Sheet>
</template>
