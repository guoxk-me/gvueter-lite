<script setup lang="ts">
import { computed } from 'vue';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import {
  FormDrawer,
  type EditorContext,
  type FormField,
  type SelectPaginatedOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';
import type { DepartmentTreeSelectOption } from '@/api/departments';
import type { RoleListResult, RoleRecord } from '@/api/roles';
import { createUser, getUser, updateUser } from '@/api/users';

const props = defineProps<{
  drawerContext: EditorContext;
  roleOptions: SelectPaginatedOptionsSource<string, unknown, RoleRecord, number, RoleListResult>;
  departmentTreeOptions: readonly DepartmentTreeSelectOption[];
  defaultRoleId: string;
  invalidateUsers: () => Promise<void>;
}>();
const drawerOpen = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{
  created: [credentials: { username: string; password: string }];
  closed: [];
  saved: [isCreated: boolean];
}>();
interface UserFormValues {
  username: string;
  displayName: string;
  email: string;
  roleId: string;
  departmentId: string | null;
  enabled: boolean;
}

const { t } = useAppI18n();
const isEditMode = computed(() => props.drawerContext.mode === 'edit');

const formFields = computed(
  () =>
    [
      {
        name: 'username',
        label: t('pages.system.users.form.username'),
        control: 'input',
        disabled: () => isEditMode.value,
        submitWhenDisabled: true,
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.users.form.usernameRequired'))
          .max(64, t('pages.system.users.form.usernameMax')),
        props: {
          placeholder: t('pages.system.users.form.usernamePlaceholder'),
        },
      },
      {
        name: 'displayName',
        label: t('pages.system.users.form.displayName'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.users.form.displayNameRequired'))
          .max(64, t('pages.system.users.form.displayNameMax')),
        props: {
          placeholder: t('pages.system.users.form.displayNamePlaceholder'),
        },
      },
      {
        name: 'email',
        label: t('pages.system.users.form.email'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .refine(
            (value) => value === '' || z.email().safeParse(value).success,
            t('pages.system.users.form.emailInvalid'),
          ),
        props: {
          placeholder: t('pages.system.users.form.emailPlaceholder'),
          type: 'email',
        },
      },
      {
        name: 'roleId',
        label: t('pages.system.users.form.role'),
        control: 'select',
        rule: z.string().min(1, t('pages.system.users.form.roleRequired')),
        props: {
          optionsSource: props.roleOptions,
          placeholder: t('pages.system.users.form.rolePlaceholder'),
        },
      },
      {
        name: 'departmentId',
        label: t('pages.system.users.form.department'),
        control: 'tree-select',
        props: {
          nodes: props.departmentTreeOptions,
          placeholder: t('pages.system.users.form.departmentPlaceholder'),
          nullable: true,
        },
      },
      {
        name: 'enabled',
        label: t('pages.system.users.form.enabled'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<UserFormValues>[],
);

async function loadUserForm(context: EditorContext): Promise<UserFormValues> {
  if (context.mode === 'create') {
    // AI modified: elevated roles always require an explicit selection.
    return {
      username: '',
      displayName: '',
      email: '',
      roleId: props.defaultRoleId,
      departmentId: null,
      enabled: true,
    };
  }
  const user = await getUser(String(context.id));
  return {
    username: user.username,
    displayName: user.displayName,
    email: user.email ?? '',
    roleId: user.roleId,
    departmentId: user.departmentId,
    enabled: user.enabled,
  };
}

async function submitUserForm(values: UserFormValues, context: EditorContext) {
  if (context.mode === 'create') {
    const created = await createUser({
      username: values.username.trim(),
      displayName: values.displayName.trim(),
      email: values.email.trim() || null,
      roleId: values.roleId,
      departmentId: values.departmentId,
      enabled: values.enabled,
    });
    await props.invalidateUsers();
    toast.success(t('pages.system.users.messages.created'));
    emit('created', {
      username: created.user.username,
      password: created.temporaryPassword,
    });
    return created.user;
  }
  const updated = await updateUser(String(context.id), {
    displayName: values.displayName.trim(),
    email: values.email.trim() || null,
    roleId: values.roleId,
    departmentId: values.departmentId,
    enabled: values.enabled,
  });
  await props.invalidateUsers();
  toast.success(t('pages.system.users.messages.updated'));
  return updated;
}
</script>
<template>
  <FormDrawer
    v-model:open="drawerOpen"
    :context="drawerContext"
    :title="
      isEditMode
        ? t('pages.system.users.drawer.editTitle')
        : t('pages.system.users.drawer.createTitle')
    "
    :description="
      isEditMode
        ? t('pages.system.users.drawer.editDescription')
        : t('pages.system.users.drawer.createDescription')
    "
    :fields="formFields"
    :load="loadUserForm"
    :submit="submitUserForm"
    @saved="({ context }) => emit('saved', context.mode === 'create')"
    @closed="emit('closed')"
  />
</template>
