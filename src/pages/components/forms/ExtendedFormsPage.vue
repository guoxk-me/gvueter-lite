<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { z } from 'zod';

import { PageContainer } from '@/components/layout';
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

const departmentTree = computed<readonly TreeOptionNode<number>[]>(() => [
  {
    label: t('pages.forms.extended.departments.tech'),
    value: 1,
    children: [
      {
        label: t('pages.forms.extended.departments.platform'),
        value: 11,
        children: [
          { label: t('pages.forms.extended.departments.frontend'), value: 111 },
          { label: t('pages.forms.extended.departments.backend'), value: 112 },
        ],
      },
      { label: t('pages.forms.extended.departments.data'), value: 12 },
    ],
  },
  {
    label: t('pages.forms.extended.departments.product'),
    value: 2,
    children: [
      { label: t('pages.forms.extended.departments.design'), value: 21 },
      { label: t('pages.forms.extended.departments.research'), value: 22, disabled: true },
    ],
  },
]);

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
    title: t('pages.forms.extended.groups.choiceAndRangeTitle'),
    description: t('pages.forms.extended.groups.choiceAndRangeDesc'),
    columns: 2,
  },
  {
    id: 'timeAndTree',
    title: t('pages.forms.extended.groups.timeAndTreeTitle'),
    description: t('pages.forms.extended.groups.timeAndTreeDesc'),
    columns: 2,
  },
]);

const fields = computed(
  () =>
    [
      {
        name: 'deployStrategy',
        label: t('pages.forms.extended.fields.deployStrategy'),
        group: 'choiceAndRange',
        colSpan: 'full',
        control: 'radio-group',
        props: {
          variant: 'card',
          orientation: 'horizontal',
          options: [
            {
              label: t('pages.forms.extended.options.canary'),
              value: 'canary',
              description: t('pages.forms.extended.options.canaryDesc'),
            },
            {
              label: t('pages.forms.extended.options.blueGreen'),
              value: 'blue-green',
              description: t('pages.forms.extended.options.blueGreenDesc'),
            },
            {
              label: t('pages.forms.extended.options.rolling'),
              value: 'rolling',
              description: t('pages.forms.extended.options.rollingDesc'),
            },
          ],
        },
      },
      {
        name: 'notifyChannels',
        label: t('pages.forms.extended.fields.notifyChannels'),
        group: 'choiceAndRange',
        control: 'checkbox-group',
        rule: z.array(z.string()).min(1, t('pages.forms.extended.validation.channelRequired')),
        props: {
          showSelectAll: true,
          orientation: 'horizontal',
          options: [
            { label: t('pages.forms.extended.options.inbox'), value: 'inbox' },
            { label: t('pages.forms.extended.options.email'), value: 'email' },
            { label: t('pages.forms.extended.options.webhook'), value: 'webhook' },
            { label: t('pages.forms.extended.options.sms'), value: 'sms', disabled: true },
          ],
        },
      },
      {
        name: 'cpuWeight',
        label: t('pages.forms.extended.fields.cpuWeight'),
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
        label: t('pages.forms.extended.fields.keywords'),
        group: 'choiceAndRange',
        control: 'tags-input',
        props: {
          max: 6,
          clearable: true,
        },
      },
      {
        name: 'verifyCode',
        label: t('pages.forms.extended.fields.verifyCode'),
        group: 'choiceAndRange',
        control: 'pin-input',
        rule: z
          .string()
          .refine(
            (v) => v.length === 0 || v.length === 6,
            t('pages.forms.extended.validation.verifyCodeLength'),
          ),
        props: {
          length: 6,
          type: 'number',
        },
      },
      {
        name: 'dailySyncTime',
        label: t('pages.forms.extended.fields.dailySyncTime'),
        group: 'timeAndTree',
        control: 'time',
        props: {
          granularity: 'minute',
          nullable: true,
        },
      },
      {
        name: 'releaseAt',
        label: t('pages.forms.extended.fields.releaseAt'),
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
        label: t('pages.forms.extended.fields.departmentId'),
        group: 'timeAndTree',
        control: 'tree-select',
        props: {
          nodes: departmentTree.value,
          onlyLeaf: true,
          searchable: true,
          nullable: true,
        },
      },
      {
        name: 'scopeDeptIds',
        label: t('pages.forms.extended.fields.scopeDeptIds'),
        group: 'timeAndTree',
        control: 'tree-select',
        props: {
          nodes: departmentTree.value,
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
  <PageContainer layout="content" as="div" class="max-w-[1120px] gap-5 pb-6">
    <section class="rounded-xl bg-card p-5 shadow-xs ring-1 ring-border/60">
      <div class="mb-5 border-b pb-4">
        <h2 class="text-base font-semibold text-foreground">{{ t('nav.pages.extended-forms') }}</h2>
        <p class="mt-1 text-xs text-muted-foreground">
          {{ t('pages.forms.extended.subtitle') }}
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
  </PageContainer>
</template>
