<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, watch } from 'vue';

import { Button } from '@/components/ui/button';

import { useQuery } from '@tanstack/vue-query';
import { useQueryRuntime } from '@/query/runtime';
import { waitForExample, orderAmount, type ExampleOrder } from './structure-query';
import type { PreviewState } from './project-query';
const props = defineProps<{ order: ExampleOrder; state: PreviewState; demoKey: string }>();
const emit = defineEmits<{ collapse: [] }>();
const runtime = useQueryRuntime();
let hasFailed = false;
watch(
  () => [props.state, props.demoKey],
  () => {
    hasFailed = false;
  },
);
// AI modified: details have their own cancellable query; a failed detail never replaces the parent list.
const detail = useQuery(
  computed(() => ({
    queryKey: [
      runtime.identity.value?.context ?? '',
      'order-detail-example',
      props.demoKey,
      props.order.id,
      props.state,
    ],
    enabled: Boolean(runtime.identity.value),
    // AI modified: a demo only restarts explicitly, not on tab focus or cache ageing.
    staleTime: Infinity,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const state = props.state;
      const amount = props.order.amount;
      await waitForExample(signal, state === 'slow');
      if (state === 'error' && !hasFailed) {
        hasFailed = true;
        throw new Error('示例明细首次加载失败，请重试。');
      }
      // AI modified: line subtotals reconcile to the parent order, including multi-quantity products.
      return state === 'empty'
        ? []
        : [
            { id: 'service', name: '标准服务包', quantity: 2, amount: amount * 0.6 },
            { id: 'setup', name: '部署与培训', quantity: 1, amount: amount * 0.3 },
            { id: 'support', name: '年度技术支持', quantity: 1, amount: amount * 0.1 },
          ];
    },
  })),
  runtime.client,
);
</script>
<template>
  <div class="space-y-3 text-sm" :aria-busy="detail.isFetching.value">
    <!-- AI modified: local collapse stays reachable after the row toggle scrolls out of view. -->
    <div class="flex items-center justify-between gap-2">
      <h3 class="min-w-0 break-words font-medium">{{ order.id }} 商品明细</h3>
      <Button
        variant="ghost"
        class="shrink-0"
        :aria-label="`收起 ${order.id} 本条明细`"
        @click="emit('collapse')"
        >收起本条</Button
      >
    </div>
    <p v-if="detail.isPending.value" role="status" class="py-4 text-muted-foreground">
      正在加载明细…
    </p>
    <div v-else-if="detail.isError.value" class="flex flex-wrap items-center gap-3 py-3">
      <p :role="detail.isFetching.value ? 'status' : 'alert'">
        {{ detail.isFetching.value ? '正在重试明细…' : '明细加载失败，请重试。' }}
      </p>
      <Button variant="outline" :disabled="detail.isFetching.value" @click="detail.refetch()">{{
        detail.isFetching.value ? '正在重试…' : '重试明细'
      }}</Button>
    </div>
    <p v-else-if="!detail.data.value?.length" role="status" class="py-4 text-muted-foreground">
      暂无商品明细
    </p>
    <template v-else>
      <div
        v-for="product in detail.data.value"
        :key="product.id"
        class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
      >
        <!-- AI modified: distinguish unit price from subtotal for multi-quantity products. -->
        <div class="min-w-0 space-y-1">
          <p>{{ product.name }} × {{ product.quantity }}</p>
          <p class="text-xs text-muted-foreground">
            单价：¥ {{ orderAmount.format(product.amount / product.quantity) }}
          </p>
        </div>
        <span class="tabular-nums">小计：¥ {{ orderAmount.format(product.amount) }}</span>
      </div>
      <p class="text-right font-medium tabular-nums">
        订单合计：¥ {{ orderAmount.format(order.amount) }}
      </p>
      <p class="text-xs leading-5 text-muted-foreground">收货地址：{{ order.address }}</p>
    </template>
  </div>
</template>
