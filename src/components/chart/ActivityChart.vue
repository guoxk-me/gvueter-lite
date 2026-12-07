<script setup lang="ts">
import { ref, useId } from 'vue';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import ChartContainer from './ChartContainer.vue';
import ChartLegendContent from './ChartLegendContent.vue';
import VisXYContainer from '@unovis/vue/containers/xy-container';
import VisLine from '@unovis/vue/components/line';
import VisArea from '@unovis/vue/components/area';
import VisGroupedBar from '@unovis/vue/components/grouped-bar';
import VisStackedBar from '@unovis/vue/components/stacked-bar';
import VisAxis from '@unovis/vue/components/axis';
import VisCrosshair from '@unovis/vue/components/crosshair';
import VisTooltip from '@unovis/vue/components/tooltip';
import type { ActivityDay } from '@/types/dashboard';
import { useAppI18n } from '@/locales';
const props = defineProps<{ days: ActivityDay[]; kind: 'line' | 'area' | 'bar'; title: string }>();
const { t } = useAppI18n();
// AI modified: the showcase compares totals and individual series using the same time window.
const isStacked = ref(false);
const stackedSwitchId = useId();
const gradientId = 'activity-fill-' + useId();
const svgDefs = `<linearGradient id="${gradientId}" x2="0" y2="1"><stop offset="0%" stop-color="var(--chart-2)" stop-opacity=".55"/><stop offset="100%" stop-color="var(--chart-2)" stop-opacity=".04"/></linearGradient>`;
const x = (_: ActivityDay, i: number) => i;
const series = [(d: ActivityDay) => d.logins, (d: ActivityDay) => d.operations];
const colors = ['var(--chart-2)', 'var(--chart-4)'];
const tick = (i: number | Date) => props.days[Number(i)]?.date.slice(5) ?? '';
function tooltip(day: ActivityDay) {
  const el = document.createElement('span');
  el.textContent =
    day.date +
    ' · ' +
    t('pages.components.charts.logins') +
    ' ' +
    day.logins +
    ' · ' +
    t('pages.components.charts.operations') +
    ' ' +
    day.operations;
  return el;
}
</script>
<template>
  <ChartContainer :title="title" data-chart="activity">
    <div v-if="kind === 'bar'" class="mb-2 flex items-center gap-2">
      <Switch :id="stackedSwitchId" v-model="isStacked" />
      <Label :for="stackedSwitchId">{{ t('pages.components.charts.stackSeries') }}</Label>
    </div>
    <VisXYContainer
      :svg-defs="svgDefs"
      v-if="days.length"
      :data="days"
      :height="200"
      :duration="0"
      :aria-label="title"
    >
      <VisArea v-if="kind === 'area'" :x="x" :y="series[0]!" :color="'url(#' + gradientId + ')'" />
      <VisStackedBar v-if="kind === 'bar' && isStacked" :x="x" :y="series" :color="colors" />
      <VisGroupedBar v-else-if="kind === 'bar'" :x="x" :y="series" :color="colors" />
      <VisLine v-else :x="x" :y="series" :color="colors" />
      <VisAxis type="x" :tick-format="tick" :num-ticks="5" /><VisAxis type="y" :num-ticks="4" />
      <VisCrosshair :x="x" :y="series" :template="tooltip" /><VisTooltip />
    </VisXYContainer>
    <ChartLegendContent
      :entries="
        ['logins', 'operations'].map((key, i) => ({
          label: t('pages.components.charts.' + key),
          color: colors[i]!,
        }))
      "
    />
  </ChartContainer>
</template>
