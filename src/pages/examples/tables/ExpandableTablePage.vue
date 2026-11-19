<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef, useId, h } from 'vue';

import { Label } from '@/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';

import ExampleFilterSelect from './ExampleFilterSelect.vue';
import ExampleFilterDate from './ExampleFilterDate.vue';
import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import ExampleTableLayout from './ExampleTableLayout.vue';
import OrderDetails from './OrderDetails.vue';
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
import type { PreviewState } from './project-query';
const runtime = useQueryRuntime();
const state = shallowRef<ListPreviewState>('normal');
const detailState = shallowRef<PreviewState>('normal');
// AI modified: each explicit demo run has its own cache identity; retries still share that run.
const demoId = useId();
const demoRun = shallowRef(0);
const detailLabels = {
  normal: '正常明细',
  empty: '空明细',
  slow: '慢速明细',
  error: '首次失败，可重试',
};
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
  { id: 'id', title: '订单编号', field: 'id', width: 150 },
  { id: 'customer', title: '客户名称', field: 'customer', width: 190 },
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
];
const query = (request: TableRequest<BusinessSearch, ListPreview>) =>
  exampleListQuery(runtime.identity.value?.context ?? '', 'expandable-example', orders, request);
function selectDetailState(value: unknown) {
  if (value === 'normal' || value === 'empty' || value === 'slow' || value === 'error') {
    detailState.value = value;
    demoRun.value++;
  }
}
</script>
<template>
  <ExampleTableLayout
    v-model="state"
    description="订单与商品 · 展开后独立加载明细，支持同时查看多条订单"
  >
    <template #instructions
      ><p class="leading-5">翻页、排序或搜索后收起明细；刷新当前列表保留展开状态。</p></template
    >
    <template #state-summary
      ><span v-if="detailState !== 'normal'" class="ml-3 text-foreground"
        >明细：{{ detailLabels[detailState] }}</span
      ></template
    >
    <template #states>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <Label for="order-detail-state">明细状态</Label>
        <!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
        <Select :model-value="detailState" @update:model-value="selectDetailState"
          ><SelectTrigger id="order-detail-state" class="min-h-11 md:min-h-8"
            ><SelectValue /></SelectTrigger
          ><SelectContent position="popper" :collision-padding="8"
            ><SelectGroup>
              <SelectItem v-for="(label, key) in detailLabels" :key="key" :value="key">{{
                label
              }}</SelectItem>
            </SelectGroup></SelectContent
          ></Select
        >
        <Button variant="outline" @click="demoRun++">重新演示明细</Button>
      </div>
      <p class="mt-2 leading-5">展开订单查看明细；重新演示会重置已展开订单的加载状态。</p>
    </template>
    <template #default="{ preview, restoreNormal }">
      <DataTable
        table-id="可展开订单表格"
        :query="query"
        :columns="columns"
        :search-fields="fields"
        search-summary
        :search-defaults="businessSearchDefaults"
        :query-context="preview"
        :page-size="10"
        :page-size-options="[10, 20]"
      >
        <!-- AI modified: show filter context without adding more horizontal columns. -->
        <template #cell-customer="{ row }"
          ><div class="min-w-0 space-y-1">
            <div>{{ row.customer }}</div>
            <p class="text-xs text-muted-foreground">{{ row.owner }} · {{ row.region }}</p>
          </div></template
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
        <template #toolbar="{ collapseAll, canCollapseAll }">
          <h2 class="mr-auto text-sm font-semibold">订单与商品明细</h2>
          <Button variant="ghost" :disabled="!canCollapseAll" @click="collapseAll">收起全部</Button>
        </template>
        <template #row-detail="{ row, collapse }"
          ><OrderDetails
            :order="row"
            :state="detailState"
            :demo-key="`${demoId}-${demoRun}`"
            @collapse="collapse"
        /></template>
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
    </template>
  </ExampleTableLayout>
</template>
