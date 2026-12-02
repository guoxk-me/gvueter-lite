<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RefreshCw } from '@lucide/vue';
import { getSystemMonitor } from '@/api/monitor';
import { useQueryRuntime } from '@/query/runtime';
import { usePageRefresh, useTabActive } from '@/composables/use-tab-lifecycle';
import { Descriptions, DescriptionItem } from '@/components/descriptions';
import { DistributionChart } from '@/components/ui/chart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppI18n } from '@/locales';
const { t, locale } = useAppI18n();
const runtime = useQueryRuntime();
const active = useTabActive();
const autoRefresh = shallowRef(false);
// AI modified: hidden tabs release their poller; manual refresh uses the same account-scoped query.
const { data, isFetching, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => [runtime.identity.value?.context, 'system-monitor']),
  enabled: computed(() => active.value && !!runtime.identity.value),
  queryFn: ({ signal }) => getSystemMonitor(signal),
  refetchInterval: computed(() => (autoRefresh.value && active.value ? 15000 : false)),
});
usePageRefresh(() => refetch());
function size(bytes: number) {
  const unit = bytes >= 1024 ** 3 ? 'GiB' : 'MiB';
  return (
    new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(
      bytes / 1024 ** (unit === 'GiB' ? 3 : 2),
    ) +
    ' ' +
    unit
  );
}
const memoryShares = computed(() => {
  const memory = data.value?.memory;
  if (!memory?.systemTotalBytes) return [];
  const free = Math.round((100 * memory.systemFreeBytes) / memory.systemTotalBytes);
  return [
    { category: t('monitor.used') + ' (%)', count: 100 - free },
    { category: t('monitor.free') + ' (%)', count: free },
  ];
});
</script>
<template>
  <section class="mx-auto w-full max-w-6xl space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-semibold">{{ t('monitor.overview') }}</h2>
        <p v-if="data" class="mt-1 text-xs text-muted-foreground">
          {{ t('monitor.captured') }} ·
          <time :datetime="data.capturedAt">{{
            new Date(data.capturedAt).toLocaleString(locale)
          }}</time>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <Switch id="monitor-poll" v-model="autoRefresh" /><Label for="monitor-poll">{{
          t('monitor.poll')
        }}</Label
        ><Button size="sm" variant="outline" :disabled="isFetching" @click="refetch()"
          ><RefreshCw :class="isFetching && 'animate-spin motion-reduce:animate-none'" />{{
            t('monitor.refresh')
          }}</Button
        >
      </div>
    </header>
    <div v-if="isError" role="alert" class="flex items-center gap-3 rounded-xl border p-4">
      {{ t('form.loadFailed')
      }}<Button variant="outline" :disabled="isFetching" @click="refetch()">{{
        t('common.retry')
      }}</Button>
    </div>
    <Skeleton v-if="isPending" class="h-64 w-full rounded-xl" />
    <template v-if="data">
      <div class="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section class="space-y-4 rounded-xl border bg-card p-5">
          <h2 class="font-semibold">{{ t('monitor.runtime') }}</h2>
          <Descriptions :columns="3">
            <DescriptionItem label="Node.js" :value="data.runtime.nodeVersion" />
            <DescriptionItem
              :label="t('monitor.platform')"
              :value="data.runtime.platform + ' / ' + data.runtime.arch"
            />
            <DescriptionItem label="PID" :value="data.runtime.pid" />
            <DescriptionItem
              :label="t('monitor.uptime')"
              :value="t('monitor.minutes', { count: Math.floor(data.runtime.uptimeSeconds / 60) })"
            />
            <DescriptionItem :label="t('monitor.cores')" :value="data.cpu.cores" />
            <DescriptionItem
              :label="t('monitor.load')"
              :value="data.cpu.loadAverage.map((n) => n.toFixed(2)).join(' / ')"
            />
            <DescriptionItem label="RSS" :value="size(data.memory.rssBytes)" />
            <DescriptionItem
              :label="t('monitor.heap')"
              :value="size(data.memory.heapUsedBytes) + ' / ' + size(data.memory.heapTotalBytes)"
            />
            <DescriptionItem
              :label="t('monitor.systemMemory')"
              :value="size(data.memory.systemTotalBytes)"
            />
          </Descriptions>
        </section>
        <DistributionChart :entries="memoryShares" :title="t('monitor.memory')" />
      </div>
      <section class="space-y-4 rounded-xl border bg-card p-5">
        <header class="flex items-center gap-2">
          <h2 class="font-semibold">PostgreSQL</h2>
          <Badge variant="secondary">{{ t('monitor.up') }}</Badge>
        </header>
        <Descriptions :columns="3">
          <DescriptionItem :label="t('monitor.dbVersion')" :value="data.database.version" />
          <DescriptionItem :label="t('monitor.latency')" :value="data.database.latencyMs + ' ms'" />
          <DescriptionItem
            :label="t('monitor.size')"
            :value="size(data.database.databaseSizeBytes)"
          />
          <DescriptionItem
            :label="t('monitor.connections')"
            :value="data.database.activeConnections"
          />
          <DescriptionItem
            v-for="(count, name) in data.database.tables"
            :key="name"
            :label="t('monitor.' + name)"
            :value="count"
          />
        </Descriptions>
      </section>
      <section class="space-y-3 rounded-xl border bg-card p-5">
        <h2 class="font-semibold">{{ t('monitor.storage') }}</h2>
        <Descriptions
          ><DescriptionItem
            :label="t('monitor.driver')"
            :value="data.storage.driver" /><DescriptionItem
            :label="t('monitor.fileLimit')"
            :value="data.storage.maxFileSizeMb + ' MiB'"
        /></Descriptions>
      </section>
    </template>
  </section>
</template>
