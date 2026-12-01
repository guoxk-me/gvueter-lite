<script setup lang="ts">
import { ActivityChart, DistributionChart, ChartPeriod } from '@/components/ui/chart';
import { ref, computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useQueryRuntime } from '@/query/runtime';

import { getDashboardOverview } from '@/api/dashboard';
import { useAppI18n } from '@/locales';
import { Button } from '@/components/ui/button';
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const days = ref(7);
const { data, isError, refetch } = useQuery({
  queryKey: computed(() => [runtime.identity.value?.context, 'dashboard-overview', days.value]),
  enabled: computed(() => !!runtime.identity.value),
  queryFn: ({ signal }) => getDashboardOverview(days.value, signal),
});

const groups = computed(() =>
  data.value?.scope === 'global'
    ? data.value.roleDistribution.map((row) => ({ category: row.roleName, count: row.count }))
    : (data.value?.deviceDistribution.map((row) => ({
        ...row,
        category: t('charts.' + row.category),
      })) ?? []),
);
</script>
<template>
  <section class="space-y-3">
    <header class="flex items-center justify-between">
      <h2 class="font-semibold">
        {{ t(data?.scope === 'personal' ? 'charts.personal' : 'charts.activity') }}
      </h2>
      <ChartPeriod v-model="days" />
    </header>
    <Button v-if="isError" variant="outline" @click="refetch()">{{
      t('pages.system.settings.retry')
    }}</Button>
    <div v-if="data" class="grid gap-3 xl:grid-cols-[2fr_1fr_1fr]">
      <ActivityChart
        kind="area"
        :days="data.activityTrend"
        :title="t('charts.trend')"
      /><DistributionChart
        :entries="groups"
        :title="t(data.scope === 'global' ? 'charts.roles' : 'charts.devices')"
      /><DistributionChart :entries="data.actionBreakdown" :title="t('charts.actions')" />
    </div>
  </section>
</template>
