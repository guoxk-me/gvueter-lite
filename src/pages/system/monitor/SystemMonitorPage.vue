<script setup lang="ts">
import { PageContainer } from '@/components/layout';

import { formatBytes, formatDateTime } from '@/utils';

import { computed, shallowRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { RefreshCw } from '@lucide/vue';
import { monitorQueryKeys, getSystemMonitor } from '@/api/monitor';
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
  queryKey: computed(() => monitorQueryKeys.snapshot(runtime.identity.value?.context)),
  enabled: computed(() => active.value && !!runtime.identity.value),
  queryFn: ({ signal }) => getSystemMonitor(signal),
  refetchInterval: computed(() => (autoRefresh.value && active.value ? 15000 : false)),
});
usePageRefresh(() => refetch());
const memoryShares = computed(() => {
  const memory = data.value?.memory;
  if (!memory?.systemTotalBytes) return [];
  const free = Math.round((100 * memory.systemFreeBytes) / memory.systemTotalBytes);
  return [
    { category: t('pages.system.monitor.used') + ' (%)', count: 100 - free },
    { category: t('pages.system.monitor.free') + ' (%)', count: free },
  ];
});
</script>
<template>
  <PageContainer layout="content">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-semibold">{{ t('pages.system.monitor.overview') }}</h2>
        <p v-if="data" class="mt-1 text-xs text-muted-foreground">
          {{ t('pages.system.monitor.captured') }} ·
          <time :datetime="data.capturedAt">{{
            formatDateTime(data.capturedAt, locale, 'local')
          }}</time>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <Switch id="monitor-poll" v-model="autoRefresh" /><Label for="monitor-poll">{{
          t('pages.system.monitor.poll')
        }}</Label
        ><Button size="sm" variant="outline" :disabled="isFetching" @click="refetch()"
          ><RefreshCw :class="isFetching && 'animate-spin motion-reduce:animate-none'" />{{
            t('pages.system.monitor.refresh')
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
          <h2 class="font-semibold">{{ t('pages.system.monitor.runtime') }}</h2>
          <Descriptions :columns="3">
            <DescriptionItem label="Node.js" :value="data.runtime.nodeVersion" />
            <DescriptionItem
              :label="t('pages.system.monitor.platform')"
              :value="data.runtime.platform + ' / ' + data.runtime.arch"
            />
            <DescriptionItem label="PID" :value="data.runtime.pid" />
            <DescriptionItem
              :label="t('pages.system.monitor.uptime')"
              :value="
                t('pages.system.monitor.minutes', {
                  count: Math.floor(data.runtime.uptimeSeconds / 60),
                })
              "
            />
            <DescriptionItem :label="t('pages.system.monitor.cores')" :value="data.cpu.cores" />
            <DescriptionItem
              :label="t('pages.system.monitor.load')"
              :value="data.cpu.loadAverage.map((n) => n.toFixed(2)).join(' / ')"
            />
            <DescriptionItem
              label="RSS"
              :value="formatBytes(data.memory.rssBytes, locale, 'memory')"
            />
            <DescriptionItem
              :label="t('pages.system.monitor.heap')"
              :value="
                formatBytes(data.memory.heapUsedBytes, locale, 'memory') +
                ' / ' +
                formatBytes(data.memory.heapTotalBytes, locale, 'memory')
              "
            />
            <DescriptionItem
              :label="t('pages.system.monitor.systemMemory')"
              :value="formatBytes(data.memory.systemTotalBytes, locale, 'memory')"
            />
          </Descriptions>
        </section>
        <DistributionChart :entries="memoryShares" :title="t('pages.system.monitor.memory')" />
      </div>
      <section class="space-y-4 rounded-xl border bg-card p-5">
        <header class="flex items-center gap-2">
          <h2 class="font-semibold">PostgreSQL</h2>
          <Badge variant="secondary">{{ t('pages.system.monitor.up') }}</Badge>
        </header>
        <Descriptions :columns="3">
          <DescriptionItem
            :label="t('pages.system.monitor.dbVersion')"
            :value="data.database.version"
          />
          <DescriptionItem
            :label="t('pages.system.monitor.latency')"
            :value="data.database.latencyMs + ' ms'"
          />
          <DescriptionItem
            :label="t('pages.system.monitor.size')"
            :value="formatBytes(data.database.databaseSizeBytes, locale, 'memory')"
          />
          <DescriptionItem
            :label="t('pages.system.monitor.connections')"
            :value="data.database.activeConnections"
          />
          <DescriptionItem
            v-for="(count, name) in data.database.tables"
            :key="name"
            :label="t('pages.system.monitor.' + name)"
            :value="count"
          />
        </Descriptions>
      </section>
      <section class="space-y-3 rounded-xl border bg-card p-5">
        <h2 class="font-semibold">{{ t('pages.system.monitor.storage') }}</h2>
        <Descriptions
          ><DescriptionItem
            :label="t('pages.system.monitor.driver')"
            :value="data.storage.driver" /><DescriptionItem
            :label="t('pages.system.monitor.fileLimit')"
            :value="data.storage.maxFileSizeMb + ' MiB'"
        /></Descriptions>
      </section>
    </template>
  </PageContainer>
</template>
