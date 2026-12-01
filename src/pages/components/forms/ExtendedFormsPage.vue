<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { z } from 'zod';

import { SchemaForm, type FormField, type FormGroup, type TreeOptionNode } from '@/components/form';
import { useAppI18n } from '@/locales';

interface ExtendedFormValues {
  deployStrategy: string;
  notifyChannels: string[];
  cpuWeight: number;
  keywords: string[];
  verifyCode: string;
  dailySyncTime: string | null;
  releaseAt: string | null;
  departmentId: number | null;
  scopeDeptIds: number[];
}

const { t } = useAppI18n();

const departmentTree: readonly TreeOptionNode<number>[] = [
  {
    label: '技术研发中心',
    value: 1,
    children: [
      {
        label: '平台架构部',
        value: 11,
        children: [
          { label: '前端基础组', value: 111 },
          { label: '后端核心组', value: 112 },
        ],
      },
      { label: '数据工程部', value: 12 },
    ],
  },
  {
    label: '产品设计中心',
    value: 2,
    children: [
      { label: '交互设计组', value: 21 },
      { label: '用户研究组', value: 22, disabled: true },
    ],
  },
];

const initialValues: ExtendedFormValues = {
  deployStrategy: 'canary',
  notifyChannels: ['email', 'webhook'],
  cpuWeight: 60,
  keywords: ['vue3', 'shadcn'],
  verifyCode: '',
  dailySyncTime: '09:30',
  releaseAt: '2026-12-01 14:00',
  departmentId: 111,
  scopeDeptIds: [111, 12],
};

const groups = computed<readonly FormGroup[]>(() => [
  {
    id: 'choiceAndRange',
    title: '选择、滑块与结构化输入',
    description:
      '演示 radio-group（卡片/单选）、checkbox-group（全选）、slider、tags-input 与 pin-input。',
    columns: 2,
  },
  {
    id: 'timeAndTree',
    title: '时间与树形选择',
    description:
      '演示纯日历/时间运算（无时区漂移）的 time / datetime 与支持搜索/叶子限制的 tree-select。',
    columns: 2,
  },
]);

const fields = computed(
  () =>
    [
      {
        name: 'deployStrategy',
        label: '发布策略（RadioGroup 卡片）',
        group: 'choiceAndRange',
        colSpan: 'full',
        control: 'radio-group',
        props: {
          variant: 'card',
          orientation: 'horizontal',
          options: [
            { label: '灰度发布', value: 'canary', description: '先切 10% 流量验证指标后再全量' },
            { label: '蓝绿部署', value: 'blue-green', description: '双环境并行，支持秒级回滚' },
            { label: '直接滚动', value: 'rolling', description: '按批次逐步替换现有实例' },
          ],
        },
      },
      {
        name: 'notifyChannels',
        label: '通知渠道（CheckboxGroup）',
        group: 'choiceAndRange',
        control: 'checkbox-group',
        rule: z.array(z.string()).min(1, '至少选择一个通知渠道'),
        props: {
          showSelectAll: true,
          orientation: 'horizontal',
          options: [
            { label: '站内信', value: 'inbox' },
            { label: '邮件通知', value: 'email' },
            { label: 'Webhook', value: 'webhook' },
            { label: '短信告警', value: 'sms', disabled: true },
          ],
        },
      },
      {
        name: 'cpuWeight',
        label: '灰度流量比例（Slider）',
        group: 'choiceAndRange',
        control: 'slider',
        props: {
          min: 0,
          max: 100,
          step: 5,
          unit: '%',
        },
      },
      {
        name: 'keywords',
        label: '检索标签（TagsInput）',
        group: 'choiceAndRange',
        control: 'tags-input',
        props: {
          max: 6,
          clearable: true,
        },
      },
      {
        name: 'verifyCode',
        label: '安全验证码（PinInput）',
        group: 'choiceAndRange',
        control: 'pin-input',
        rule: z.string().refine((v) => v.length === 0 || v.length === 6, '请输入完整 6 位验证码'),
        props: {
          length: 6,
          type: 'number',
        },
      },
      {
        name: 'dailySyncTime',
        label: '每日同步时间（Time）',
        group: 'timeAndTree',
        control: 'time',
        props: {
          granularity: 'minute',
          nullable: true,
        },
      },
      {
        name: 'releaseAt',
        label: '计划发布时间（DateTime）',
        group: 'timeAndTree',
        control: 'datetime',
        props: {
          granularity: 'minute',
          nullable: true,
          showNow: true,
        },
      },
      {
        name: 'departmentId',
        label: '归属部门（TreeSelect 仅叶子）',
        group: 'timeAndTree',
        control: 'tree-select',
        props: {
          nodes: departmentTree,
          onlyLeaf: true,
          searchable: true,
          nullable: true,
        },
      },
      {
        name: 'scopeDeptIds',
        label: '可见范围（TreeSelect 多选）',
        group: 'timeAndTree',
        control: 'tree-select',
        props: {
          nodes: departmentTree,
          multiple: true,
          searchable: true,
          maxDisplayCount: 2,
        },
      },
    ] as const satisfies readonly FormField<ExtendedFormValues>[],
);

const lastPayload = shallowRef('');

async function handleSubmit(values: unknown) {
  lastPayload.value = JSON.stringify(values, null, 2);
  toast.success(t('pages.forms.savedToast'));
  return values;
}
</script>

<template>
  <div class="mx-auto flex w-full min-w-0 max-w-[1120px] flex-col gap-5 pb-6">
    <section class="rounded-xl bg-card p-5 shadow-xs ring-1 ring-border/60">
      <div class="mb-5 border-b pb-4">
        <h2 class="text-base font-semibold text-foreground">{{ t('nav.pages.extended-forms') }}</h2>
        <p class="mt-1 text-xs text-muted-foreground">
          覆盖单选框组、多选框组、滑块、标签输入、验证码、时间／日期时间与树形选择等 8 类扩展控件。
        </p>
      </div>

      <SchemaForm
        protect-navigation
        :initial-values="initialValues"
        :fields="fields"
        :groups="groups"
        :submit="handleSubmit"
      />
    </section>

    <section class="rounded-xl bg-card p-5 shadow-xs ring-1 ring-border/60">
      <h2 class="text-sm font-semibold text-foreground">{{ t('pages.forms.resultHeading') }}</h2>
      <pre
        v-if="lastPayload"
        data-slot="form-submit-payload"
        class="mt-3 overflow-x-auto rounded-lg bg-muted/60 p-3 font-mono text-xs leading-5 text-foreground"
        >{{ lastPayload }}</pre>
      <p v-else class="mt-2 text-xs text-muted-foreground">{{ t('pages.forms.resultEmpty') }}</p>
    </section>
  </div>
</template>
