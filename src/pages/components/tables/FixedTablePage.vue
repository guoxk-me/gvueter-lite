<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef } from 'vue';

import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'vue-sonner';
import { copyText } from '@/composables/clipboard';

import {
  DataTable,
  TablePageContainer,
  TableRowActions,
  urlDateRangeCodec,
  urlDelimitedEnumCodec,
  urlEnumCodec,
  urlNumberRangeCodec,
  urlStringCodec,
  useTableUrlSync,
  type DataTableColumn,
  type TableRequest,
} from '@/components/table';

import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import {
  orders,
  orderAmount,
  tableListQuery,
  type OrderRecord,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';

const { t, locale } = useAppI18n();
const runtime = useQueryRuntime();
const selectedOrder = shallowRef<OrderRecord | null>(null);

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
  {
    id: 'id',
    title: t('pages.tables.orders.columns.id'),
    field: 'id',
    width: 150,
    fixed: 'left',
    copyable: true,
  },
  {
    id: 'customer',
    title: t('pages.tables.orders.columns.customer'),
    field: 'customer',
    width: 200,
  },
  { id: 'owner', title: t('pages.tables.orders.columns.owner'), field: 'owner', width: 100 },
  {
    id: 'region',
    title: t('pages.tables.orders.columns.region'),
    read: (row) => translateOrderRegion(row.region),
    width: 100,
  },
  {
    id: 'amount',
    title: t('pages.tables.orders.columns.amount'),
    field: 'amount',
    sortField: 'amount',
    width: 150,
    align: 'right',
    summary: (rows) =>
      `¥${rows.reduce((sum, row) => sum + row.amount, 0).toLocaleString(locale.value)}`,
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
  {
    id: 'createdAt',
    title: t('pages.tables.orders.columns.createdAt'),
    field: 'createdAt',
    sortField: 'createdAt',
    width: 160,
  },
  {
    id: 'address',
    title: t('pages.tables.orders.columns.address'),
    field: 'address',
    width: 300,
  },
  {
    id: 'remark',
    title: t('pages.tables.orders.columns.remark'),
    field: 'remark',
    width: 280,
    emptyText: '—',
  },
  { id: 'actions', title: t('pages.tables.orders.columns.actions'), width: 148, fixed: 'right' },
]);
const urlSync = useTableUrlSync<BusinessSearch>({
  searchDefaults: businessSearchDefaults,
  fields: {
    keyword: urlStringCodec,
    owner: urlEnumCodec(['林安', '陈晨', '周宁', '许言'] as const),
    status: urlEnumCodec(['待发货', '已完成'] as const),
    region: urlEnumCodec(['上海', '杭州', '深圳', '北京'] as const),
    channel: urlEnumCodec(['企业直签', '线上商城', '渠道合作'] as const),
    amountRange: urlNumberRangeCodec,
    paymentStatuses: urlDelimitedEnumCodec(['未收款', '部分收款', '已结清'] as const),
    createdPeriod: urlDateRangeCodec,
  },
  pageSizeOptions: [10, 20, 50],
  defaultPageSize: 20,
  sortableFields: ['amount', 'createdAt'],
});
const query = (request: TableRequest<BusinessSearch, undefined>) =>
  tableListQuery(runtime.identity.value?.context ?? '', 'fixed-table', orders, request);
async function copyOrderId(id: string) {
  // AI modified: only confirm a copy after the clipboard write actually succeeds.
  if (await copyText(id)) toast.success(t('pages.tables.fixed.copiedOrderId', { id }));
  else toast.error(t('pages.tables.fixed.copyOrderIdFailed', { id }));
}
</script>
<template>
  <TablePageContainer>
    <DataTable
      fill-height
      table-id="fixed-table"
      :legacy-table-ids="['固定列订单表格', 'Fixed orders']"
      :label="t('pages.tables.fixed.tableId')"
      :query="query"
      :columns="columns"
      :search-fields="fields"
      search-summary
      default-search-collapsed
      :search-defaults="businessSearchDefaults"
      :url-sync="urlSync"
      :page-size="20"
      :page-size-options="[10, 20, 50]"
      sticky-header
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
      <template #toolbar
        ><h2 class="text-sm font-semibold">{{ t('pages.tables.fixed.heading') }}</h2></template
      >
      <template #cell-actions="{ row }">
        <TableRowActions
          :row-label="row.id"
          :actions="[
            {
              id: 'view',
              label: t('common.view'),
              onClick: () => {
                selectedOrder = row;
              },
            },
            {
              id: 'copy',
              label: t('pages.tables.fixed.copyIdAction'),
              onClick: () => copyOrderId(row.id),
            },
          ]"
        />
      </template>
    </DataTable>
    <Dialog
      :open="Boolean(selectedOrder)"
      @update:open="
        (open) => {
          if (!open) selectedOrder = null;
        }
      "
    >
      <DialogContent
        ><DialogHeader
          ><DialogTitle>{{ t('pages.tables.fixed.detailTitle') }}</DialogTitle
          ><DialogDescription>{{ selectedOrder?.id }}</DialogDescription></DialogHeader
        >
        <dl v-if="selectedOrder" class="grid grid-cols-[96px_minmax(0,1fr)] gap-3 text-sm">
          <dt class="text-muted-foreground">{{ t('pages.tables.fixed.detailCustomer') }}</dt>
          <dd>{{ selectedOrder.customer }}</dd>
          <dt class="text-muted-foreground">{{ t('pages.tables.fixed.detailAmount') }}</dt>
          <dd>¥ {{ orderAmount.format(selectedOrder.amount) }}</dd>
          <dt class="text-muted-foreground">{{ t('pages.tables.fixed.detailAddress') }}</dt>
          <dd class="break-words">{{ selectedOrder.address }}</dd>
          <dt class="text-muted-foreground">{{ t('pages.tables.fixed.detailRemark') }}</dt>
          <dd>{{ selectedOrder.remark }}</dd>
        </dl>
      </DialogContent>
    </Dialog>
  </TablePageContainer>
</template>
