<script setup lang="ts">
import { ActivityChart, DistributionChart, ChartPeriod } from '@/components/ui/chart';
import { ref, computed } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { useQueryRuntime } from '@/query/runtime';

import { getDashboardOverview } from '@/api/dashboard';
import { useAppI18n } from '@/locales';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const days = ref(7);
const { data, isError, isPending, isFetching, isPlaceholderData, refetch } = useQuery({
  queryKey: computed(() => [runtime.identity.value?.context, 'dashboard-overview', days.value]),
  enabled: computed(() => !!runtime.identity.value),
  // AI modified: keep the previous period visible while the next one is loading.
  placeholderData: keepPreviousData,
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
    <div v-if="isError" role="alert" class="flex items-center gap-2 text-sm">
      {{ t('form.loadFailed') }}
      <Button variant="outline" :disabled="isFetching" @click="refetch()">{{
        t('common.retry')
      }}</Button>
    </div>
    <div v-if="isPending" class="grid gap-3 xl:grid-cols-[2fr_1fr_1fr]">
      <Skeleton v-for="card in 3" :key="card" class="h-56 w-full rounded-xl" />
    </div>
    <div
      v-else-if="data"
      class="grid gap-3 xl:grid-cols-[2fr_1fr_1fr]"
      :class="isPlaceholderData && 'opacity-60'"
      :aria-busy="isFetching"
    >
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
