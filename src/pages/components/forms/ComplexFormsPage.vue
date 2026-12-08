<script setup lang="ts">
import BookingWizard from './BookingWizard.vue';
import { computed, onBeforeUnmount, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { z } from 'zod';

import { PageContainer } from '@/components/layout';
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
const createdObjectUrls = new Set<string>();

onBeforeUnmount(() => {
  if (typeof URL.revokeObjectURL !== 'function') return;
  for (const url of createdObjectUrls) URL.revokeObjectURL(url);
  createdObjectUrls.clear();
});

async function mockUploadFile(
  file: File,
  options: { signal: AbortSignal; onProgress: (percent: number) => void },
): Promise<UploadedFileItem> {
  for (const step of [25, 60, 90, 100]) {
    if (options.signal.aborted) throw new Error('aborted');
    options.onProgress(step);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  let url: string | undefined;
  if (file.type.startsWith('image/') && typeof URL.createObjectURL === 'function') {
    url = URL.createObjectURL(file);
    createdObjectUrls.add(url);
  }
  return {
    id: `file-${++uploadSeq}`,
    name: file.name,
    size: file.size,
    type: file.type,
    url,
  };
}

const initialValues = computed<ComplexFormValues>(() => ({
  title: t('pages.forms.complex.defaults.title'),
  attachments: [
    { id: 'seed-1', name: 'architecture-v2.pdf', size: 245_760, type: 'application/pdf' },
  ],
  contacts: [
    {
      name: t('pages.forms.complex.defaults.contactName'),
      role: 'tech-lead',
      quota: 30,
      primary: true,
    },
  ],
  content: t('pages.forms.complex.defaults.content'),
}));

const contactSubFields = computed(
  () =>
    [
      {
        name: 'name',
        label: t('pages.forms.complex.fields.contactName'),
        control: 'input',
        rule: z.string().min(1, t('pages.forms.complex.validation.contactNameRequired')),
        props: { placeholder: t('pages.forms.complex.fields.contactNamePlaceholder') },
      },
      {
        name: 'role',
        label: t('pages.forms.complex.fields.contactRole'),
        control: 'select',
        props: {
          options: [
            { label: t('pages.forms.complex.roles.techLead'), value: 'tech-lead' },
            { label: t('pages.forms.complex.roles.productManager'), value: 'product-manager' },
            { label: t('pages.forms.complex.roles.qaLead'), value: 'qa-lead' },
          ],
          placeholder: t('pages.forms.complex.fields.contactRolePlaceholder'),
        },
      },
      {
        name: 'quota',
        label: t('pages.forms.complex.fields.contactQuota'),
        control: 'number',
        props: { min: 0, max: 365, suffix: t('pages.forms.complex.fields.contactQuotaSuffix') },
      },
      {
        name: 'primary',
        label: t('pages.forms.complex.fields.contactPrimary'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<ContactItem>[],
);

const groups = computed<readonly FormGroup[]>(() => [
  {
    id: 'basic',
    title: t('pages.forms.complex.groups.basicTitle'),
    description: t('pages.forms.complex.groups.basicDesc'),
    columns: 1,
  },
  {
    id: 'dynamicList',
    title: t('pages.forms.complex.groups.dynamicListTitle'),
    description: t('pages.forms.complex.groups.dynamicListDesc'),
    columns: 1,
  },
  {
    id: 'richEditor',
    title: t('pages.forms.complex.groups.richEditorTitle'),
    description: t('pages.forms.complex.groups.richEditorDesc'),
    columns: 1,
  },
]);

const fields = computed(
  () =>
    [
      {
        name: 'title',
        label: t('pages.forms.complex.fields.title'),
        group: 'basic',
        control: 'input',
        rule: z.string().min(1, t('pages.forms.complex.validation.titleRequired')),
        props: { clearable: true, placeholder: t('pages.forms.complex.fields.titlePlaceholder') },
      },
      {
        name: 'attachments',
        label: t('pages.forms.complex.fields.attachments'),
        group: 'basic',
        control: 'upload',
        props: {
          upload: mockUploadFile,
          maxSize: 5 * 1024 * 1024,
          maxCount: 5,
          listType: 'list',
          hint: t('pages.forms.complex.fields.attachmentsHint'),
        },
      },
      {
        name: 'contacts',
        label: t('pages.forms.complex.fields.contacts'),
        group: 'dynamicList',
        control: 'field-array',
        props: {
          itemFields: contactSubFields.value,
          createItem: () => ({ name: '', role: 'tech-lead', quota: 10, primary: false }),
          columns: 2,
          minItems: 1,
          maxItems: 5,
          sortable: true,
          addLabel: t('pages.forms.complex.fields.addContact'),
        },
      },
      {
        name: 'content',
        label: t('pages.forms.complex.fields.content'),
        group: 'richEditor',
        control: 'richtext',
        rule: z.string().min(1, t('pages.forms.complex.validation.contentRequired')),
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
  <PageContainer layout="content" as="div" class="max-w-[1120px] gap-5 pb-6">
    <section class="rounded-xl bg-card p-5 shadow-xs ring-1 ring-border/60">
      <div class="mb-5 border-b pb-4">
        <h2 class="text-base font-semibold text-foreground">{{ t('nav.pages.complex-forms') }}</h2>
        <p class="mt-1 text-xs text-muted-foreground">
          {{ t('pages.forms.complex.subtitle') }}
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
    <BookingWizard />
  </PageContainer>
</template>
