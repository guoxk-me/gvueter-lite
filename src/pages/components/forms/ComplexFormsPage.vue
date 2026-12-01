<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { z } from 'zod';

import {
  SchemaForm,
  type FormField,
  type FormGroup,
  type UploadedFileItem,
} from '@/components/form';
import { useAppI18n } from '@/locales';

interface ContactItem {
  name: string;
  role: string;
  quota: number | null;
  primary: boolean;
}

interface ComplexFormValues {
  title: string;
  attachments: UploadedFileItem[];
  contacts: ContactItem[];
  content: string;
}

const { t } = useAppI18n();
let uploadSeq = 0;

async function mockUploadFile(
  file: File,
  options: { signal: AbortSignal; onProgress: (percent: number) => void },
): Promise<UploadedFileItem> {
  for (const step of [25, 60, 90, 100]) {
    if (options.signal.aborted) throw new Error('aborted');
    options.onProgress(step);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  return {
    id: `file-${++uploadSeq}`,
    name: file.name,
    size: file.size,
    type: file.type,
    url:
      file.type.startsWith('image/') && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : undefined,
  };
}

const initialValues: ComplexFormValues = {
  title: '2026 Q4 架构升级方案',
  attachments: [
    { id: 'seed-1', name: 'architecture-v2.pdf', size: 245_760, type: 'application/pdf' },
  ],
  contacts: [{ name: '林安', role: '技术负责人', quota: 30, primary: true }],
  content:
    '<h2>升级目标</h2><p>通过 <strong>SchemaForm</strong> 统一管理复杂动态表单、文件上传与富文本编辑。</p>',
};

const contactSubFields = [
  {
    name: 'name',
    label: '成员姓名',
    control: 'input',
    rule: z.string().min(1, '请输入成员姓名'),
    props: { placeholder: '请输入姓名' },
  },
  {
    name: 'role',
    label: '职责角色',
    control: 'select',
    props: {
      options: ['技术负责人', '产品经理', '测试负责人'],
      placeholder: '选择角色',
    },
  },
  {
    name: 'quota',
    label: '人天预算',
    control: 'number',
    props: { min: 0, max: 365, suffix: '天' },
  },
  {
    name: 'primary',
    label: '主责人',
    control: 'switch',
  },
] as const satisfies readonly FormField<ContactItem>[];

const groups = computed<readonly FormGroup[]>(() => [
  {
    id: 'basic',
    title: '文档与附件',
    description: '演示协议解耦的 upload 上传控件（拖拽、进度、大小/数量校验与上传中锁定提交）。',
    columns: 1,
  },
  {
    id: 'dynamicList',
    title: '动态子表单（FieldArray）',
    description: '支持声明式子字段、动态增删、上下排序与逐行独立校验。',
    columns: 1,
  },
  {
    id: 'richEditor',
    title: '富文本内容（Tiptap）',
    description: '基于 Tiptap 3 + StarterKit，支持常用格式工具栏、撤销/重做与字数统计。',
    columns: 1,
  },
]);

const fields = computed(
  () =>
    [
      {
        name: 'title',
        label: '方案标题',
        group: 'basic',
        control: 'input',
        rule: z.string().min(1, '请输入方案标题'),
        props: { clearable: true, placeholder: '请输入标题' },
      },
      {
        name: 'attachments',
        label: '相关附件（Upload）',
        group: 'basic',
        control: 'upload',
        props: {
          upload: mockUploadFile,
          maxSize: 5 * 1024 * 1024,
          maxCount: 5,
          listType: 'list',
          hint: '单文件不超过 5MB，最多 5 个文件',
        },
      },
      {
        name: 'contacts',
        label: '项目成员列表',
        group: 'dynamicList',
        control: 'field-array',
        props: {
          itemFields: contactSubFields,
          createItem: () => ({ name: '', role: '技术负责人', quota: 10, primary: false }),
          columns: 2,
          minItems: 1,
          maxItems: 5,
          sortable: true,
          addLabel: '新增成员',
        },
      },
      {
        name: 'content',
        label: '正文说明',
        group: 'richEditor',
        control: 'richtext',
        rule: z.string().min(1, '请输入正文内容'),
        props: {
          minHeight: 180,
          maxLength: 2000,
        },
      },
    ] as const satisfies readonly FormField<ComplexFormValues>[],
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
        <h2 class="text-base font-semibold text-foreground">{{ t('nav.pages.complex-forms') }}</h2>
        <p class="mt-1 text-xs text-muted-foreground">
          覆盖文件上传（Upload）、动态子表单（FieldArray）与 Tiptap
          富文本编辑器（RichText）等复杂表单场景。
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
