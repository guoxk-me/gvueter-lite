<script setup lang="ts">
import { ActivityChart, DistributionChart, ChartPeriod } from '@/components/chart';
import { PageContainer } from '@/components/layout';
import { computed, ref } from 'vue';
import { useAppI18n } from '@/locales';
const { t } = useAppI18n();
const days = ref(7);
// AI modified: illustrative data is local to the showcase; the home dashboard reads actual account-scoped activity.
const samples = computed(() =>
  Array.from({ length: days.value }, (_, i) => ({
    date: new Date(Date.UTC(2026, 10, i + 1)).toISOString().slice(0, 10),
    logins: 3 + (i % 6),
    operations: 4 + ((i * 7) % 19),
  })),
);
const totals = computed(() =>
  ['logins', 'operations'].map((key) => ({
    category: t('pages.components.charts.' + key),
    count: samples.value.reduce((sum, day) => sum + day[key as 'logins' | 'operations'], 0),
  })),
);
</script>
<template>
  <PageContainer layout="content" as="section" class="max-w-none gap-4">
    <ChartPeriod v-model="days" />
    <div class="grid gap-4 lg:grid-cols-2">
      <ActivityChart
        v-for="kind in ['line', 'bar', 'area'] as const"
        :key="kind"
        :kind="kind"
        :days="samples"
        :title="t('pages.components.charts.' + kind)"
      /><DistributionChart :entries="totals" :title="t('pages.components.charts.donut')" />
    </div>
  </PageContainer>
</template>
