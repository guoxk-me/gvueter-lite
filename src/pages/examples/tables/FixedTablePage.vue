<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef, h } from 'vue';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';

import ExampleFilterSelect from './ExampleFilterSelect.vue';
import ExampleFilterDate from './ExampleFilterDate.vue';
import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import ExampleTableLayout from './ExampleTableLayout.vue';
import {
  orders,
  orderAmount,
  exampleListQuery,
  type ExampleOrder,
  type ListPreview,
  type ListPreviewState,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';
const runtime = useQueryRuntime();
const state = shallowRef<ListPreviewState>('normal');
const selectedOrder = shallowRef<ExampleOrder | null>(null);
const fields = [
  {
    name: 'keyword',
    label: '订单关键词',
    control: 'input',
    props: { placeholder: '订单编号、客户或负责人' },
  },
  {
    name: 'owner',
    label: '负责人',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, { context, choices: ['林安', '陈晨', '周宁', '许言'] }),
  },
  {
    name: 'status',
    label: '订单状态',
    control: 'input',
    render: (context) => h(ExampleFilterSelect, { context, choices: ['待发货', '已完成'] }),
  },
  {
    name: 'region',
    label: '订单地区',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, { context, choices: ['上海', '杭州', '深圳', '北京'] }),
  },
  {
    name: 'channel',
    label: '订单渠道',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, { context, choices: ['企业直签', '线上商城', '渠道合作'] }),
  },
  {
    name: 'amountBand',
    label: '订单金额',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, { context, choices: ['5000元以下', '5000元及以上'] }),
  },

  // AI modified: date and multi-select examples participate in the existing query/reset lifecycle.
  {
    name: 'paymentStatuses',
    label: '回款状态',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, {
        context,
        choices: ['未收款', '部分收款', '已结清'],
        multiple: true,
      }),
  },
  {
    name: 'createdPeriod',
    label: '创建日期区间',
    control: 'input',
    render: (context) => h(ExampleFilterDate, { context, label: '创建日期区间', range: true }),
  },
] as const satisfies readonly FormField<BusinessSearch>[];
const columns: readonly DataTableColumn<ExampleOrder>[] = [
  { id: 'id', title: '订单编号', field: 'id', width: 150, fixed: 'left' },
  { id: 'customer', title: '客户名称', field: 'customer', width: 200 },
  { id: 'owner', title: '负责人', field: 'owner', width: 100 },
  { id: 'region', title: '地区', field: 'region', width: 100 },
  {
    id: 'amount',
    title: '金额（元）',
    field: 'amount',
    sortField: 'amount',
    width: 150,
    align: 'right',
  },
  { id: 'status', title: '状态', field: 'status', width: 120 },
  { id: 'channel', title: '订单渠道', field: 'channel', width: 120 },
  { id: 'paymentStatus', title: '回款状态', field: 'paymentStatus', width: 120 },
  { id: 'createdAt', title: '创建日期', field: 'createdAt', sortField: 'createdAt', width: 160 },
  { id: 'address', title: '收货地址', field: 'address', width: 300 },
  { id: 'remark', title: '备注', field: 'remark', width: 280 },
  { id: 'actions', title: '操作', width: 88, fixed: 'right' },
];
const query = (request: TableRequest<BusinessSearch, ListPreview>) =>
  exampleListQuery(runtime.identity.value?.context ?? '', 'fixed-example', orders, request);
</script>
<template>
  <ExampleTableLayout v-model="state" description="订单列表 · 固定表头、左侧编号与右侧操作">
    <template #instructions
      ><p class="leading-5">
        在表格内上下、左右滚动。手机仅固定右侧操作列，为内容保留空间。
      </p></template
    >
    <template #default="{ preview, restoreNormal }">
      <DataTable
        table-id="固定列订单表格"
        :query="query"
        :columns="columns"
        :search-fields="fields"
        search-summary
        :search-defaults="businessSearchDefaults"
        :query-context="preview"
        :page-size="20"
        :page-size-options="[10, 20, 50]"
        :scroll-height="420"
        sticky-header
      >
        <!-- AI modified: amounts and statuses use the same reading rules across both order scenes. -->
        <template #cell-amount="{ row }"
          ><span class="tabular-nums">{{ orderAmount.format(row.amount) }}</span></template
        >
        <template #cell-status="{ row }">
          <Badge
            variant="outline"
            :class="
              row.status === '已完成'
                ? 'border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-amber-600/20 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            "
            >{{ row.status }}</Badge
          >
        </template>
        <template #toolbar><h2 class="mr-auto text-sm font-semibold">订单记录</h2></template>
        <template #cell-actions="{ row }"
          ><Button
            variant="ghost"
            size="sm"
            :aria-label="`查看 ${row.id}`"
            @click="selectedOrder = row"
            >查看</Button
          ></template
        >
        <template #error-actions="{ focusResults, isFetching }">
          <template v-if="preview.state === 'error'">
            <p>持续失败演示，重试仍会失败。</p>
            <Button
              variant="outline"
              :disabled="isFetching"
              @click="
                restoreNormal();
                focusResults();
              "
              >恢复正常列表</Button
            >
          </template>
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
            ><DialogTitle>订单详情</DialogTitle
            ><DialogDescription>{{ selectedOrder?.id }} · 只读示例</DialogDescription></DialogHeader
          >
          <dl v-if="selectedOrder" class="grid grid-cols-[80px_minmax(0,1fr)] gap-3 text-sm">
            <dt class="text-muted-foreground">客户</dt>
            <dd>{{ selectedOrder.customer }}</dd>
            <dt class="text-muted-foreground">金额</dt>
            <dd>¥ {{ orderAmount.format(selectedOrder.amount) }}</dd>
            <dt class="text-muted-foreground">收货地址</dt>
            <dd class="break-words">{{ selectedOrder.address }}</dd>
            <dt class="text-muted-foreground">备注</dt>
            <dd>{{ selectedOrder.remark }}</dd>
          </dl>
        </DialogContent>
      </Dialog>
    </template>
  </ExampleTableLayout>
</template>
