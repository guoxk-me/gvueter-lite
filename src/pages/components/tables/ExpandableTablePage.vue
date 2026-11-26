<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import {
  DataTable,
  TablePageContainer,
  type DataTableColumn,
  type TableRequest,
} from '@/components/table';

import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import OrderDetails from './OrderDetails.vue';
import {
  orders,
  orderAmount,
  tableListQuery,
  type OrderRecord,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';

const { t } = useAppI18n();
const runtime = useQueryRuntime();

function translateOrderStatus(status: string) {
  return status === '已完成'
    ? t('pages.tables.orders.status.completed')
    : t('pages.tables.orders.status.pending');
}
function translateOrderRegion(region: string) {
  const map: Record<string, string> = {
    上海: t('pages.tables.orders.region.shanghai'),
    杭州: t('pages.tables.orders.region.hangzhou'),
    深圳: t('pages.tables.orders.region.shenzhen'),
    北京: t('pages.tables.orders.region.beijing'),
  };
  return map[region] ?? region;
}
function translateOrderChannel(channel: string) {
  const map: Record<string, string> = {
    企业直签: t('pages.tables.orders.channel.direct'),
    线上商城: t('pages.tables.orders.channel.online'),
    渠道合作: t('pages.tables.orders.channel.partner'),
  };
  return map[channel] ?? channel;
}
function translatePaymentStatus(paymentStatus: string) {
  const map: Record<string, string> = {
    未收款: t('pages.tables.orders.paymentStatus.unpaid'),
    部分收款: t('pages.tables.orders.paymentStatus.partial'),
    已结清: t('pages.tables.orders.paymentStatus.paid'),
  };
  return map[paymentStatus] ?? paymentStatus;
}

const fields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.tables.orders.keywordLabel'),
        control: 'input',
        props: { placeholder: t('pages.tables.orders.keywordPlaceholder') },
      },
      {
        name: 'owner',
        label: t('pages.tables.orders.ownerLabel'),
        control: 'select',
        props: { options: ['林安', '陈晨', '周宁', '许言'], searchable: true },
      },
      {
        name: 'status',
        label: t('pages.tables.orders.statusLabel'),
        control: 'select',
        props: {
          options: [
            { value: '待发货', label: t('pages.tables.orders.status.pending') },
            { value: '已完成', label: t('pages.tables.orders.status.completed') },
          ],
        },
      },
      {
        name: 'region',
        label: t('pages.tables.orders.regionLabel'),
        control: 'select',
        props: {
          options: [
            { value: '上海', label: t('pages.tables.orders.region.shanghai') },
            { value: '杭州', label: t('pages.tables.orders.region.hangzhou') },
            { value: '深圳', label: t('pages.tables.orders.region.shenzhen') },
            { value: '北京', label: t('pages.tables.orders.region.beijing') },
          ],
        },
      },
      {
        name: 'channel',
        label: t('pages.tables.orders.channelLabel'),
        control: 'select',
        props: {
          options: [
            { value: '企业直签', label: t('pages.tables.orders.channel.direct') },
            { value: '线上商城', label: t('pages.tables.orders.channel.online') },
            { value: '渠道合作', label: t('pages.tables.orders.channel.partner') },
          ],
        },
      },
      {
        name: 'amountRange',
        label: t('pages.tables.orders.amountBandLabel'),
        control: 'number-range',
        props: {
          prefix: '¥',
          minPlaceholder: t('pages.tables.orders.amountRange.minPlaceholder'),
          maxPlaceholder: t('pages.tables.orders.amountRange.maxPlaceholder'),
        },
      },
      {
        name: 'paymentStatuses',
        label: t('pages.tables.orders.paymentStatusLabel'),
        control: 'select',
        props: {
          options: [
            { value: '未收款', label: t('pages.tables.orders.paymentStatus.unpaid') },
            { value: '部分收款', label: t('pages.tables.orders.paymentStatus.partial') },
            { value: '已结清', label: t('pages.tables.orders.paymentStatus.paid') },
          ],
          multiple: true,
        },
      },
      {
        name: 'createdPeriod',
        label: t('pages.tables.orders.createdPeriodLabel'),
        control: 'date-range',
      },
    ] as const satisfies readonly FormField<BusinessSearch>[],
);
const columns = computed<readonly DataTableColumn<OrderRecord>[]>(() => [
  { id: 'id', title: t('pages.tables.orders.columns.id'), field: 'id', width: 150 },
  {
    id: 'customer',
    title: t('pages.tables.orders.columns.customer'),
    field: 'customer',
    width: 190,
  },
  {
    id: 'amount',
    title: t('pages.tables.orders.columns.amount'),
    field: 'amount',
    sortField: 'amount',
    width: 150,
    align: 'right',
  },
  {
    id: 'status',
    title: t('pages.tables.orders.columns.status'),
    read: (row) => translateOrderStatus(row.status),
    width: 120,
  },
  {
    id: 'channel',
    title: t('pages.tables.orders.columns.channel'),
    read: (row) => translateOrderChannel(row.channel),
    width: 120,
  },
  {
    id: 'paymentStatus',
    title: t('pages.tables.orders.columns.paymentStatus'),
    read: (row) => translatePaymentStatus(row.paymentStatus),
    width: 120,
  },
]);
const query = (request: TableRequest<BusinessSearch, undefined>) =>
  tableListQuery(runtime.identity.value?.context ?? '', 'expandable-table', orders, request);
</script>
<template>
  <TablePageContainer>
    <DataTable
      fill-height
      table-id="expandable-table"
      :legacy-table-ids="['可展开订单表格', 'Expandable orders']"
      :label="t('pages.tables.expandable.tableId')"
      :query="query"
      :columns="columns"
      :search-fields="fields"
      search-summary
      default-search-collapsed
      :search-defaults="businessSearchDefaults"
      :page-size="10"
      :page-size-options="[10, 20]"
    >
      <!-- AI modified: show filter context without adding more horizontal columns. -->
      <template #cell-customer="{ row }"
        ><div class="min-w-0 space-y-1">
          <div>{{ row.customer }}</div>
          <p class="text-xs text-muted-foreground">
            {{ row.owner }} · {{ translateOrderRegion(row.region) }}
          </p>
        </div></template
      >
      <!-- AI modified: amounts and statuses use the same reading rules across both order scenes. -->
      <template #cell-amount="{ row }"
        ><span class="font-medium tabular-nums">{{
          orderAmount.format(row.amount)
        }}</span></template
      >
      <template #cell-status="{ row }">
        <Badge
          variant="secondary"
          class="rounded-md border-0 px-2 py-0.5 font-medium"
          :class="
            row.status === '已完成'
              ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-[#fdf5ea] text-[#966222] dark:bg-amber-500/15 dark:text-amber-400'
          "
          >{{ translateOrderStatus(row.status) }}</Badge
        >
      </template>
      <template #toolbar="{ collapseAll, canCollapseAll }">
        <h2 class="shrink-0 text-sm font-semibold">{{ t('pages.tables.expandable.heading') }}</h2>
        <Button variant="ghost" :disabled="!canCollapseAll" @click="collapseAll">{{
          t('pages.tables.expandable.collapseAll')
        }}</Button>
      </template>
      <template #row-detail="{ row, collapse }"
        ><OrderDetails :order="row" @collapse="collapse"
      /></template>
    </DataTable>
  </TablePageContainer>
</template>
