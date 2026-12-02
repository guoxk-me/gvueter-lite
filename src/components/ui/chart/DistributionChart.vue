<script setup lang="ts">
import ChartContainer from './ChartContainer.vue';
import ChartLegendContent from './ChartLegendContent.vue';
import VisSingleContainer from '@unovis/vue/containers/single-container';
import VisDonut from '@unovis/vue/components/donut';
import type { Distribution } from '@/types/dashboard';
import { useAppI18n } from '@/locales';
defineProps<{ entries: Distribution[]; title: string }>();
const { t } = useAppI18n();
const colors = Array.from({ length: 5 }, (_, i) => 'var(--chart-' + (i + 1) + ')');
const value = (entry: Distribution) => entry.count;
</script>
<template>
  <ChartContainer :title="title" data-chart="distribution">
    <VisSingleContainer
      v-if="entries.some((entry) => entry.count)"
      :data="entries"
      :height="160"
      :duration="0"
      ><VisDonut :value="value" :color="colors" :arc-width="22"
    /></VisSingleContainer>
    <p v-else class="py-10 text-center text-muted-foreground">
      {{ t('pages.components.charts.empty') }}
    </p>
    <ChartLegendContent
      :entries="
        entries.map((entry, i) => ({
          label: entry.category,
          count: entry.count,
          color: colors[i % 5]!,
        }))
      "
    />
  </ChartContainer>
</template>
