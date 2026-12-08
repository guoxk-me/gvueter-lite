<script setup lang="ts">
import { useDict } from '@/features/dicts/use-dict';
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { Button } from '@/components/ui/button';
import {
  FormDrawer,
  type EditorContext,
  type FormField,
  type SelectPaginatedOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';
import { isSafeInternalPath } from '@/utils';
import { confirmWrite, writeFingerprint } from '@/query/confirmed-write';
import { hasWriteReceipt } from '@/api/auth';
import { useQueryRuntime } from '@/query/runtime';
import {
  departmentsQueryKeys,
  listDepartmentTree,
  toDepartmentTreeOptions,
} from '@/api/departments';
import {
  notificationQueryKeys,
  listAnnouncementRecipients,
  publishAnnouncement,
  type AnnouncementRecipientPage,
  type AnnouncementTargetScope,
} from '@/api/notifications';

// AI modified: The editor owns recipient lookup, validation and confirmed publication.
interface AnnouncementFormValues {
  title: string;
  category: string;
  targetScope: AnnouncementTargetScope;
  targetRoleIds: string[];
  targetDepartmentIds: string[];
  targetUserIds: string[];
  linkUrl: string;
  content: string;
}

const props = defineProps<{
  onPublished: () => Promise<void>;
}>();
const drawerOpen = defineModel<boolean>('open', { required: true });
const drawerContext: EditorContext = { mode: 'create' };
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const { optionsSource } = useDict('notice_type');
const departmentsQuery = useQuery({
  queryKey: computed(() => [...departmentsQueryKeys.tree(authContextKey.value), 'enabled']),
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: false }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && drawerOpen.value),
});

function recipientOptions(
  scope: 'roles' | 'users',
): SelectPaginatedOptionsSource<
  string,
  AnnouncementFormValues,
  AnnouncementRecipientPage['records'][number],
  number,
  AnnouncementRecipientPage
> {
  // Query the announcement-scoped directory only when the picker is used.
  return {
    mode: 'paginated',
    remoteSearch: true,
    query: ({ keyword }) => ({
      queryKey: [...notificationQueryKeys.recipients(authContextKey.value), scope, keyword],
      initialPageParam: 1,
      queryFn: ({ pageParam, signal }) =>
        listAnnouncementRecipients(scope, keyword, pageParam, signal),
      getNextPageParam: (last, pages) => {
        const loaded = pages.reduce((count, page) => count + page.records.length, 0);
        return last.records.length > 0 && loaded < last.total ? pages.length + 1 : undefined;
      },
    }),
  };
}
const roleRecipients = recipientOptions('roles');
const userRecipients = recipientOptions('users');

const departmentTreeOptions = computed(() =>
  toDepartmentTreeOptions(departmentsQuery.data.value ?? []),
);

const scopeOptions = computed(() => [
  { label: t('pages.system.announcements.scopes.all'), value: 'all' as const },
  { label: t('pages.system.announcements.scopes.roles'), value: 'roles' as const },
  { label: t('pages.system.announcements.scopes.departments'), value: 'departments' as const },
  { label: t('pages.system.announcements.scopes.users'), value: 'users' as const },
]);

const formFields = computed(
  () =>
    [
      {
        name: 'title',
        label: t('pages.system.announcements.form.title'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.announcements.validation.titleRequired'))
          .max(120, t('pages.system.announcements.validation.titleMax')),
        props: { placeholder: t('pages.system.announcements.form.titlePlaceholder') },
      },
      {
        name: 'category',
        label: t('pages.system.announcements.form.category'),
        control: 'select',
        rule: z.string().trim().min(1, t('pages.system.announcements.validation.categoryRequired')),
        props: {
          optionsSource,
          placeholder: t('pages.system.announcements.form.categoryPlaceholder'),
        },
      },
      {
        name: 'targetScope',
        label: t('pages.system.announcements.form.scope'),
        control: 'radio-group',
        props: {
          options: scopeOptions.value,
          orientation: 'horizontal',
        },
      },
      {
        name: 'targetRoleIds',
        label: t('pages.system.announcements.form.targetRoles'),
        control: 'multi-select',
        hidden: (values) => values.targetScope !== 'roles',
        rule: z.array(z.string()).min(1, t('pages.system.announcements.validation.rolesRequired')),
        submitWhenHidden: true,
        props: {
          optionsSource: roleRecipients,
          searchable: true,
        },
      },
      {
        name: 'targetDepartmentIds',
        label: t('pages.system.announcements.form.targetDepartments'),
        control: 'tree-select',
        hidden: (values) => values.targetScope !== 'departments',
        rule: z
          .array(z.string())
          .min(1, t('pages.system.announcements.validation.departmentsRequired')),
        submitWhenHidden: true,
        props: {
          nodes: departmentTreeOptions.value,
          multiple: true,
          placeholder: t('pages.system.announcements.form.targetDepartmentsPlaceholder'),
        },
      },
      {
        name: 'targetUserIds',
        label: t('pages.system.announcements.form.targetUsers'),
        control: 'multi-select',
        hidden: (values) => values.targetScope !== 'users',
        rule: z.array(z.string()).min(1, t('pages.system.announcements.validation.usersRequired')),
        submitWhenHidden: true,
        props: {
          optionsSource: userRecipients,
          searchable: true,
        },
      },
      {
        name: 'linkUrl',
        label: t('pages.system.announcements.form.linkUrl'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .refine(
            (val) => !val || isSafeInternalPath(val),
            t('pages.system.announcements.validation.linkUrlInvalid'),
          ),
        props: { placeholder: t('pages.system.announcements.form.linkUrlPlaceholder') },
      },
      {
        name: 'content',
        label: t('pages.system.announcements.form.content'),
        control: 'textarea',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.announcements.validation.contentRequired'))
          .max(5000, t('pages.system.announcements.validation.contentMax')),
        props: {
          rows: 5,
          placeholder: t('pages.system.announcements.form.contentPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<AnnouncementFormValues>[],
);

async function loadAnnouncementForm(): Promise<AnnouncementFormValues> {
  return {
    title: '',
    category: 'announcement',
    targetScope: 'all',
    targetRoleIds: [],
    targetDepartmentIds: [],
    targetUserIds: [],
    linkUrl: '',
    content: '',
  };
}

async function handleSubmit(values: AnnouncementFormValues) {
  const targetIds =
    values.targetScope === 'roles'
      ? values.targetRoleIds
      : values.targetScope === 'departments'
        ? values.targetDepartmentIds
        : values.targetScope === 'users'
          ? values.targetUserIds
          : [];
  const announcement = {
    title: values.title.trim(),
    category: values.category.trim(),
    targetScope: values.targetScope,
    targetIds: [...new Set(targetIds)].sort(),
    linkUrl: values.linkUrl.trim() || null,
    content: values.content.trim(),
  };
  await confirmWrite(
    runtime,
    'publish-announcement',
    () => writeFingerprint(JSON.stringify(announcement)),
    (id, context) => publishAnnouncement(announcement, id, context),
    (id, context) => hasWriteReceipt('publish-announcement', id, context),
  );
  toast.success(t('pages.system.announcements.publishSuccess'));
  await props.onPublished();
}
</script>

<template>
  <FormDrawer
    v-model:open="drawerOpen"
    :context="drawerContext"
    :title="t('pages.system.announcements.drawerTitle')"
    :description="t('pages.system.announcements.drawerDescription')"
    :fields="formFields"
    :load="loadAnnouncementForm"
    :submit="handleSubmit"
  >
    <template #notice>
      <div
        v-if="departmentsQuery.isError.value"
        role="alert"
        class="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
      >
        <span>{{ t('form.loadFailed') }}</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          :disabled="departmentsQuery.isFetching.value"
          @click="departmentsQuery.refetch()"
        >
          {{ t('common.retry') }}
        </Button>
      </div>
    </template>
  </FormDrawer>
</template>
