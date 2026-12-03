<script setup lang="ts">
import { computed } from 'vue';
import { z } from 'zod';
import { FormDrawer, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { jobsQueryKeys, updateScheduledJob, type ScheduledJob } from '@/api/jobs';
import { useQueryRuntime } from '@/query/runtime';
import { getNextCronDate } from '@/utils/job-cron';
import JobCronField from './JobCronField.vue';
const props = defineProps<{ job: ScheduledJob }>();
const open = defineModel<boolean>('open', { required: true });
const { t } = useAppI18n(),
  runtime = useQueryRuntime();
const label = (k: string) => t('pages.system.jobs.' + k);
type JobSettings = {
  cronExpression: string;
  enabled: boolean;
  description: string;
  retentionDays: number | null;
  timeoutMs: number | null;
};
const context = computed(() => ({ mode: 'edit' as const, id: props.job.id }));
const fields = computed(
  () =>
    [
      {
        name: 'cronExpression',
        label: label('cron'),
        control: 'input',
        rule: z.string().refine((s) => {
          try {
            getNextCronDate(s);
            return true;
          } catch {
            return false;
          }
        }, label('invalid')),
      },
      {
        name: 'retentionDays',
        label: label('retention'),
        control: 'number',
        rule: z
          .number()
          .int()
          .min(['cleanup_old_audit_logs', 'cleanup_job_runs'].includes(props.job.code) ? 7 : 1)
          .max(props.job.code === 'cleanup_job_runs' ? 365 : 365000),
      },
      {
        name: 'timeoutMs',
        label: label('timeout'),
        control: 'number',
        rule: z.number().int().min(1000).max(300000),
      },
      { name: 'description', label: label('desc'), control: 'textarea', rule: z.string().max(500) },
      { name: 'enabled', label: label('enabled'), control: 'switch' },
    ] as const satisfies readonly FormField<JobSettings>[],
);
function load(): JobSettings {
  const j = props.job;
  return {
    cronExpression: j.cronExpression,
    enabled: j.enabled,
    description: j.description,
    retentionDays: j.payload.retentionDays,
    timeoutMs: j.timeoutMs,
  };
}
async function save(s: JobSettings) {
  const key = runtime.identity.value?.context ?? '';
  const { retentionDays, timeoutMs, ...rest } = s;
  if (retentionDays === null || timeoutMs === null)
    throw Error(t('pages.system.jobs.invalidNumber'));
  await updateScheduledJob(props.job.id, { ...rest, timeoutMs, payload: { retentionDays } });
  await runtime.client.invalidateQueries({ queryKey: jobsQueryKeys.list(key) });
}
</script>
<template>
  <FormDrawer
    v-model:open="open"
    :context="context"
    :title="label('edit')"
    :description="label(job.code)"
    :fields="fields"
    :load="load"
    :submit="save"
  >
    <template #field-cronExpression="field">
      <JobCronField :field="field" />
    </template>
  </FormDrawer>
</template>
