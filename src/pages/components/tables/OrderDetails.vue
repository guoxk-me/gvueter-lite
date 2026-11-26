<script setup lang="ts">
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
import { orderAmount, type OrderRecord } from './structure-query';
const props = defineProps<{ order: OrderRecord }>();
const emit = defineEmits<{ collapse: [] }>();
const { t } = useAppI18n();
// AI modified: local line amounts are available with the order, including when it is reopened.
const products = computed(() => [
  {
    id: 'service',
    name: t('pages.tables.expandable.items.service'),
    quantity: 2,
    amount: props.order.amount * 0.6,
  },
  {
    id: 'setup',
    name: t('pages.tables.expandable.items.setup'),
    quantity: 1,
    amount: props.order.amount * 0.3,
  },
  {
    id: 'support',
    name: t('pages.tables.expandable.items.support'),
    quantity: 1,
    amount: props.order.amount * 0.1,
  },
]);
</script>
<template>
  <div class="space-y-3 text-sm">
    <!-- AI modified: local collapse stays reachable after the row toggle scrolls out of view. -->
    <div class="flex items-center justify-between gap-2">
      <h3 class="min-w-0 break-words font-medium">
        {{ t('pages.tables.expandable.itemsHeading', { id: order.id }) }}
      </h3>
      <Button
        variant="ghost"
        class="shrink-0"
        :aria-label="t('pages.tables.expandable.collapseItemLabel', { id: order.id })"
        @click="emit('collapse')"
        >{{ t('pages.tables.expandable.collapseItem') }}</Button
      >
    </div>

    <div
      v-for="product in products"
      :key="product.id"
      class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/50 bg-card p-3 shadow-2xs"
    >
      <!-- AI modified: distinguish unit price from subtotal for multi-quantity products. -->
      <div class="min-w-0 space-y-1">
        <p>{{ product.name }} × {{ product.quantity }}</p>
        <p class="text-xs text-muted-foreground">
          {{
            t('pages.tables.expandable.unitPrice', {
              price: orderAmount.format(product.amount / product.quantity),
            })
          }}
        </p>
      </div>
      <span class="tabular-nums">{{
        t('pages.tables.expandable.subtotal', { amount: orderAmount.format(product.amount) })
      }}</span>
    </div>
    <p class="text-right font-medium tabular-nums">
      {{ t('pages.tables.expandable.orderTotal', { amount: orderAmount.format(order.amount) }) }}
    </p>
    <p class="text-xs leading-5 text-muted-foreground">
      {{ t('pages.tables.expandable.address', { address: order.address }) }}
    </p>
  </div>
</template>
