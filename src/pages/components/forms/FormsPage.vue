<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { PageContainer } from '@/components/layout';
import {
  FormDialog,
  FormDrawer,
  SchemaForm,
  type EditorContext,
  type FormCrossRule,
  type FormField,
  type FormGroup,
  type SelectOptionsListResult,
  type SelectOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';

interface DemoFormValues {
  username: string;
  email: string;
  roleId: number | null;
  departmentCode: string | null;
  teamIds: number[];
  tags: string[];
  birthday: string | null;
  age: number | null;
  bio: string;
  regionCode: string | null;
  cityCode: string | null;
  projectId: number | null;
  setPassword: boolean;
  enabled: boolean;
  password: string;
  confirmPassword: string;
  minQuota: number | null;
  maxQuota: number | null;
  agreed: boolean;
}

interface EditorMemberValues {
  username: string;
  email: string;
  roleId: number | null;
  age: number | null;
  enabled: boolean;
  bio: string;
}

const { t } = useAppI18n();

const citiesByRegion: Record<string, readonly { label: string; value: string }[]> = {
  east: [
    { label: '上海', value: 'shanghai' },
    { label: '杭州', value: 'hangzhou' },
    { label: '南京', value: 'nanjing' },
  ],
  south: [
    { label: '深圳', value: 'shenzhen' },
    { label: '广州', value: 'guangzhou' },
  ],
  north: [
    { label: '北京', value: 'beijing' },
    { label: '天津', value: 'tianjin' },
  ],
};

const demoProjects = Array.from({ length: 14 }, (_, index) => ({
  id: 1001 + index,
  title: `Gvueter 专项项目 #${String(index + 1).padStart(2, '0')}`,
}));

const initialValues: DemoFormValues = {
  username: '',
  email: '',
  roleId: null,
  departmentCode: null,
  teamIds: [10],
  tags: ['core'],
  birthday: null,
  age: 28,
  bio: '',
  regionCode: 'east',
  cityCode: 'shanghai',
  projectId: 1012,
  setPassword: true,
  enabled: true,
  password: '',
  confirmPassword: '',
  minQuota: 10,
  maxQuota: 50,
  agreed: false,
};

const groups = computed<readonly FormGroup[]>(() => [
  {
    id: 'basic',
    title: t('pages.forms.groups.basic'),
    description: t('pages.forms.groups.basicDescription'),
    columns: 2,
  },
  {
    id: 'asyncLinkage',
    title: t('pages.forms.groups.asyncLinkage'),
    description: t('pages.forms.groups.asyncLinkageDescription'),
    columns: 2,
  },
  {
    id: 'security',
    title: t('pages.forms.groups.security'),
    description: t('pages.forms.groups.securityDescription'),
    columns: 2,
  },
]);

const roleOptions = computed(() => [
  { label: t('pages.forms.options.roles.admin'), value: 1 },
  { label: t('pages.forms.options.roles.editor'), value: 2 },
  { label: t('pages.forms.options.roles.auditor'), value: 3 },
]);

const departmentOptions = computed(() => [
  { label: t('pages.forms.options.departments.eng'), value: 'eng' },
  { label: t('pages.forms.options.departments.product'), value: 'product' },
  { label: t('pages.forms.options.departments.ops'), value: 'ops' },
]);

const regionOptions = computed(() => [
  { label: t('pages.tables.orders.region.east'), value: 'east' },
  { label: t('pages.tables.orders.region.south'), value: 'south' },
  { label: t('pages.tables.orders.region.north'), value: 'north' },
]);

const teamOptions = computed(() => [
  { label: t('pages.forms.options.teams.platform'), value: 10 },
  { label: t('pages.forms.options.teams.data'), value: 20 },
  { label: t('pages.forms.options.teams.frontend'), value: 30 },
]);

const tagOptions = computed(() => [
  { label: t('pages.forms.options.tags.core'), value: 'core' },
  { label: t('pages.forms.options.tags.remote'), value: 'remote' },
  { label: t('pages.forms.options.tags.oncall'), value: 'oncall' },
]);

const cityOptionsSource: SelectOptionsSource<
  string,
  DemoFormValues,
  { label: string; value: string }
> = {
  mode: 'list',
  selectedLabels: { shanghai: '上海' },
  enabled: (values) => Boolean(values.regionCode),
  query: ({ values }) => ({
    queryKey: ['forms-demo', 'cities', values.regionCode],
    enabled: Boolean(values.regionCode),
    queryFn: async () => {
      await new Promise((resolve) => setTimeout(resolve, 180));
      return values.regionCode ? (citiesByRegion[values.regionCode] ?? []) : [];
    },
  }),
};

const projectOptionsSource: SelectOptionsSource<
  number,
  DemoFormValues,
  { id: number; title: string },
  number,
  SelectOptionsListResult<{ id: number; title: string }>
> = {
  mode: 'paginated',
  remoteSearch: true,
  searchDebounceMs: 250,
  getOptionValue: (item) => item.id,
  getOptionLabel: (item) => item.title,
  resolveSelected: (ids) => ({
    queryKey: ['forms-demo', 'projects-by-id', ...ids],
    queryFn: async () => demoProjects.filter((item) => ids.includes(item.id)),
  }),
  query: ({ keyword }) => ({
    queryKey: ['forms-demo', 'projects', keyword],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      const page = Number(pageParam) || 1;
      const pageSize = 5;
      const matched = keyword
        ? demoProjects.filter(
            (item) =>
              item.title.toLowerCase().includes(keyword.toLowerCase()) ||
              String(item.id).includes(keyword),
          )
        : demoProjects;
      const start = (page - 1) * pageSize;
      return {
        records: matched.slice(start, start + pageSize),
        total: matched.length,
      };
    },
    getNextPageParam: (_lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.records.length, 0);
      const total = allPages[0]?.total ?? 0;
      return loaded < total ? allPages.length + 1 : undefined;
    },
  }),
};

const fields = computed(
  () =>
    [
      {
        name: 'username',
        label: t('pages.forms.fields.username'),
        group: 'basic',
        control: 'input',
        rule: z.string().min(1, t('pages.forms.validation.usernameRequired')),
        props: {
          placeholder: t('pages.forms.fields.usernamePlaceholder'),
          clearable: true,
        },
      },
      {
        name: 'email',
        label: t('pages.forms.fields.email'),
        group: 'basic',
        control: 'input',
        rule: z.email(t('pages.forms.validation.emailInvalid')),
        props: {
          type: 'email',
          placeholder: t('pages.forms.fields.emailPlaceholder'),
          clearable: true,
        },
      },
      {
        name: 'roleId',
        label: t('pages.forms.fields.roleId'),
        group: 'basic',
        control: 'select',
        rule: z
          .number()
          .nullable()
          .refine((value) => value !== null, t('pages.forms.validation.roleRequired')),
        props: {
          options: roleOptions.value,
          searchable: true,
          placeholder: t('pages.forms.fields.rolePlaceholder'),
        },
      },
      {
        name: 'departmentCode',
        label: t('pages.forms.fields.departmentCode'),
        group: 'basic',
        control: 'select',
        props: {
          options: departmentOptions.value,
          nullable: true,
          placeholder: t('pages.forms.fields.departmentPlaceholder'),
        },
      },
      {
        name: 'teamIds',
        label: t('pages.forms.fields.teamIds'),
        group: 'basic',
        control: 'multi-select',
        props: {
          options: teamOptions.value,
          searchable: true,
          maxDisplayCount: 2,
        },
      },
      {
        name: 'tags',
        label: t('pages.forms.fields.tags'),
        group: 'basic',
        control: 'multi-select',
        props: {
          options: tagOptions.value,
          maxDisplayCount: 2,
        },
      },
      {
        name: 'birthday',
        label: t('pages.forms.fields.birthday'),
        group: 'basic',
        control: 'date',
        props: { nullable: true },
      },
      {
        name: 'age',
        label: t('pages.forms.fields.age'),
        group: 'basic',
        control: 'number',
        props: {
          min: 0,
          max: 120,
          step: 1,
          placeholder: t('pages.forms.fields.agePlaceholder'),
          suffix: t('pages.forms.fields.ageSuffix'),
          clearable: true,
        },
      },
      {
        name: 'bio',
        label: t('pages.forms.fields.bio'),
        group: 'basic',
        colSpan: 'full',
        control: 'textarea',
        props: {
          rows: 3,
          placeholder: t('pages.forms.fields.bioPlaceholder'),
        },
      },
      {
        name: 'regionCode',
        label: t('pages.forms.fields.regionCode'),
        group: 'asyncLinkage',
        control: 'select',
        props: {
          options: regionOptions.value,
          nullable: true,
          placeholder: t('pages.forms.fields.regionPlaceholder'),
        },
      },
      {
        name: 'cityCode',
        label: t('pages.forms.fields.cityCode'),
        group: 'asyncLinkage',
        dependencies: ['regionCode'],
        clearOnDependencyChange: true,
        disabled: (values: Readonly<DemoFormValues>) => !values.regionCode,
        control: 'select',
        props: {
          optionsSource: cityOptionsSource,
          nullable: true,
          placeholder: t('pages.forms.fields.cityPlaceholder'),
        },
      },
      {
        name: 'projectId',
        label: t('pages.forms.fields.projectId'),
        group: 'asyncLinkage',
        colSpan: 'full',
        control: 'select',
        props: {
          optionsSource: projectOptionsSource,
          searchable: true,
          nullable: true,
          placeholder: t('pages.forms.fields.projectPlaceholder'),
        },
      },
      {
        name: 'setPassword',
        label: t('pages.forms.fields.setPassword'),
        group: 'security',
        control: 'switch',
      },
      {
        name: 'enabled',
        label: t('pages.forms.fields.enabled'),
        group: 'security',
        control: 'switch',
      },
      {
        name: 'password',
        label: t('pages.forms.fields.password'),
        group: 'security',
        control: 'password',
        hidden: (values: Readonly<DemoFormValues>) => !values.setPassword,
        rule: z.string().min(8, t('pages.forms.validation.passwordMin')),
        props: {
          placeholder: t('pages.forms.fields.passwordPlaceholder'),
          autocomplete: 'new-password',
        },
      },
      {
        name: 'confirmPassword',
        label: t('pages.forms.fields.confirmPassword'),
        group: 'security',
        control: 'password',
        hidden: (values: Readonly<DemoFormValues>) => !values.setPassword,
        props: {
          placeholder: t('pages.forms.fields.confirmPasswordPlaceholder'),
          autocomplete: 'new-password',
        },
      },
      {
        name: 'minQuota',
        label: t('pages.forms.fields.minQuota'),
        group: 'security',
        control: 'number',
        readonly: true,
      },
      {
        name: 'maxQuota',
        label: t('pages.forms.fields.maxQuota'),
        group: 'security',
        control: 'number',
        props: {
          placeholder: t('pages.forms.fields.maxQuotaPlaceholder'),
          clearable: true,
        },
      },
      {
        name: 'agreed',
        label: t('pages.forms.fields.agreed'),
        group: 'security',
        colSpan: 'full',
        control: 'checkbox',
        rule: z.boolean().refine((value) => value, t('pages.forms.validation.mustAgree')),
        props: {
          text: t('pages.forms.fields.agreedText'),
        },
      },
    ] as const satisfies readonly FormField<DemoFormValues>[],
);

const crossRules = computed<readonly FormCrossRule<DemoFormValues>[]>(() => [
  {
    id: 'password-match',
    dependencies: ['password', 'confirmPassword'],
    target: 'confirmPassword',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: (values) =>
      values.password !== values.confirmPassword
        ? t('pages.forms.validation.passwordMismatch')
        : null,
  },
  {
    id: 'quota-order',
    dependencies: ['minQuota', 'maxQuota'],
    target: 'maxQuota',
    whenDependencyHiddenOrDisabled: 'validate',
    validate: (values) =>
      values.minQuota !== null && values.maxQuota !== null && values.maxQuota < values.minQuota
        ? t('pages.forms.validation.quotaTooSmall', { min: values.minQuota })
        : null,
  },
]);

const lastPayload = shallowRef<string>('');

async function handleSubmit(values: unknown) {
  lastPayload.value = JSON.stringify(values, null, 2);
  toast.success(t('pages.forms.savedToast'));
  return values;
}

const dialogOpen = shallowRef(false);
const dialogContext = shallowRef<EditorContext>({ mode: 'create' });
const drawerOpen = shallowRef(false);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });

const dialogTitle = computed(() =>
  dialogContext.value.mode === 'create'
    ? t('pages.forms.dialogCreateTitle')
    : t('pages.forms.dialogEditTitle'),
);
const drawerTitle = computed(() =>
  drawerContext.value.mode === 'create'
    ? t('pages.forms.drawerCreateTitle')
    : t('pages.forms.drawerEditTitle'),
);

const editorFields = computed(
  () =>
    [
      {
        name: 'username',
        label: t('pages.forms.fields.username'),
        control: 'input',
        rule: z.string().min(1, t('pages.forms.validation.usernameRequired')),
        props: { placeholder: t('pages.forms.fields.usernamePlaceholder'), clearable: true },
      },
      {
        name: 'email',
        label: t('pages.forms.fields.email'),
        control: 'input',
        rule: z.email(t('pages.forms.validation.emailInvalid')),
        props: { type: 'email', placeholder: t('pages.forms.fields.emailPlaceholder') },
      },
      {
        name: 'roleId',
        label: t('pages.forms.fields.roleId'),
        control: 'select',
        props: { options: roleOptions.value, placeholder: t('pages.forms.fields.rolePlaceholder') },
      },
      {
        name: 'age',
        label: t('pages.forms.fields.age'),
        control: 'number',
        props: { suffix: t('pages.forms.fields.ageSuffix'), clearable: true },
      },
      {
        name: 'enabled',
        label: t('pages.forms.fields.enabled'),
        control: 'switch',
      },
      {
        name: 'bio',
        label: t('pages.forms.fields.bio'),
        colSpan: 'full',
        control: 'textarea',
        props: { rows: 3, placeholder: t('pages.forms.fields.bioPlaceholder') },
      },
    ] as const satisfies readonly FormField<EditorMemberValues>[],
);

function openDialog(context: EditorContext) {
  dialogContext.value = context;
  dialogOpen.value = true;
}

function openDrawer(context: EditorContext) {
  drawerContext.value = context;
  drawerOpen.value = true;
}

async function loadEditorMember(context: EditorContext): Promise<EditorMemberValues> {
  if (context.mode === 'create') {
    return { username: '', email: '', roleId: null, age: null, enabled: true, bio: '' };
  }
  return {
    username: 'lin.an',
    email: 'lin.an@example.com',
    roleId: 2,
    age: 30,
    enabled: true,
    bio: '负责组件中心表单与表格规范验证。',
  };
}

async function saveEditorMember(values: EditorMemberValues, context: EditorContext) {
  lastPayload.value = JSON.stringify({ context, values }, null, 2);
  return values;
}

function handleDialogSaved(event: { context: EditorContext }) {
  const mode =
    event.context.mode === 'create'
      ? t('pages.forms.dialogModeCreate')
      : t('pages.forms.dialogModeEdit');
  toast.success(t('pages.forms.dialogSavedToast', { mode }));
}

function handleDrawerSaved(event: { context: EditorContext }) {
  const mode =
    event.context.mode === 'create'
      ? t('pages.forms.dialogModeCreate')
      : t('pages.forms.dialogModeEdit');
  toast.success(t('pages.forms.drawerSavedToast', { mode }));
}
</script>

<template>
  <PageContainer layout="content" as="div" class="max-w-[1120px] gap-5 pb-6">
    <section class="rounded-xl bg-card p-5 shadow-xs ring-1 ring-border/60">
      <div class="mb-5 flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div class="min-w-0">
          <h2 class="text-base font-semibold text-foreground">{{ t('pages.forms.heading') }}</h2>
          <p class="mt-1 text-xs text-muted-foreground">{{ t('pages.forms.description') }}</p>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" @click="openDialog({ mode: 'create' })">
            {{ t('pages.forms.openCreateDialog') }}
          </Button>
          <Button variant="outline" size="sm" @click="openDialog({ mode: 'edit', id: 101 })">
            {{ t('pages.forms.openEditDialog') }}
          </Button>
          <Button variant="outline" size="sm" @click="openDrawer({ mode: 'create' })">
            {{ t('pages.forms.openCreateDrawer') }}
          </Button>
          <Button variant="outline" size="sm" @click="openDrawer({ mode: 'edit', id: 102 })">
            {{ t('pages.forms.openEditDrawer') }}
          </Button>
        </div>
      </div>

      <SchemaForm
        protect-navigation
        :initial-values="initialValues"
        :fields="fields"
        :groups="groups"
        :rules="crossRules"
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

    <FormDialog
      v-model:open="dialogOpen"
      :context="dialogContext"
      :title="dialogTitle"
      :columns="2"
      :fields="editorFields"
      :load="loadEditorMember"
      :submit="saveEditorMember"
      @saved="handleDialogSaved"
    />

    <FormDrawer
      v-model:open="drawerOpen"
      :context="drawerContext"
      :title="drawerTitle"
      :columns="2"
      :fields="editorFields"
      :load="loadEditorMember"
      :submit="saveEditorMember"
      @saved="handleDrawerSaved"
    />
  </PageContainer>
</template>
