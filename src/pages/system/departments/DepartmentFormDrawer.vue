<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import {
  FormDrawer,
  type EditorContext,
  type FormField,
  type SelectPaginatedOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';
import type { AdminUser, UserListResult } from '@/api/users';
import {
  departmentsQueryKeys,
  collectSubtreeIds,
  createDepartment,
  listDepartmentMembers,
  toDepartmentTreeOptions,
  updateDepartment,
  type DepartmentTreeNode,
} from '@/api/departments';

const props = defineProps<{
  nodes: readonly DepartmentTreeNode[];
  authContextKey: string;
  invalidateDepartmentData: () => Promise<void>;
}>();
interface DepartmentFormValues {
  parentId: string | null;
  code: string;
  name: string;
  leaderUserId: string | null;
  sortOrder: number | null;
  enabled: boolean;
  description: string;
}

const { t } = useAppI18n();
const drawerOpen = shallowRef(false);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });
const editingDepartment = shallowRef<DepartmentTreeNode | null>(null);
const presetParentId = shallowRef<string | null>(null);
// AI modified: a name-only legacy leader must remain distinguishable from explicitly clearing the field.
const legacyLeaderChoice = ':existing-leader-name:';
const leaderOptions = computed<
  SelectPaginatedOptionsSource<string, DepartmentFormValues, AdminUser, number, UserListResult>
>(() => {
  const department = editingDepartment.value;
  const selectedLabels: Record<string, string> = {};
  if (department?.leaderName)
    selectedLabels[department.leaderUserId ?? legacyLeaderChoice] = department.leaderName;
  return {
    mode: 'paginated',
    remoteSearch: true,
    selectedLabels,
    getOptionLabel: (user) => `${user.displayName} (${user.username})`,
    getOptionValue: (user) => user.id,
    query: ({ keyword }) => ({
      queryKey: [...departmentsQueryKeys.leaders(props.authContextKey), keyword],
      initialPageParam: 1,
      queryFn: ({ pageParam, signal }) =>
        listDepartmentMembers('all', { keyword, page: pageParam, pageSize: 20 }, signal),
      getNextPageParam: (last, pages) =>
        last.records.length && pages.length * 20 < last.total ? pages.length + 1 : undefined,
    }),
  };
});

const disabledParentIds = computed<ReadonlySet<string>>(() => {
  if (drawerContext.value.mode !== 'edit' || !editingDepartment.value) {
    return new Set();
  }
  return collectSubtreeIds(editingDepartment.value);
});

const parentTreeOptions = computed(() =>
  toDepartmentTreeOptions(props.nodes, disabledParentIds.value),
);

const isEditMode = computed(() => drawerContext.value.mode === 'edit');

const formFields = computed(
  () =>
    [
      {
        name: 'parentId',
        label: t('pages.system.departments.form.parent'),
        control: 'tree-select',
        props: {
          nodes: parentTreeOptions.value,
          nullable: true,
          searchable: true,
          placeholder: t('pages.system.departments.form.parentPlaceholder'),
        },
      },
      {
        name: 'code',
        label: t('pages.system.departments.form.code'),
        control: 'input',
        disabled: () => isEditMode.value,
        submitWhenDisabled: true,
        rule: z
          .string()
          .trim()
          .regex(/^[a-z][a-z0-9_-]{1,63}$/, t('pages.system.departments.form.codeRule')),
        props: {
          placeholder: t('pages.system.departments.form.codePlaceholder'),
        },
      },
      {
        name: 'name',
        label: t('pages.system.departments.form.name'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.departments.form.nameRequired'))
          .max(64, t('pages.system.departments.form.nameMax')),
        props: {
          placeholder: t('pages.system.departments.form.namePlaceholder'),
        },
      },
      {
        name: 'leaderUserId',
        label: t('pages.system.departments.form.leader'),
        control: 'select',
        props: {
          optionsSource: leaderOptions.value,
          searchable: true,
          nullable: true,
          placeholder: t('pages.system.departments.form.leaderPlaceholder'),
        },
      },
      {
        name: 'sortOrder',
        label: t('pages.system.departments.form.sortOrder'),
        control: 'number',
      },
      {
        name: 'enabled',
        label: t('pages.system.departments.form.enabled'),
        control: 'switch',
      },
      {
        name: 'description',
        label: t('pages.system.departments.form.description'),
        control: 'textarea',
        props: {
          rows: 3,
          placeholder: t('pages.system.departments.form.descriptionPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<DepartmentFormValues>[],
);

async function loadDepartmentForm(): Promise<DepartmentFormValues> {
  if (drawerContext.value.mode === 'edit' && editingDepartment.value) {
    const current = editingDepartment.value;
    return {
      parentId: current.parentId,
      code: current.code,
      name: current.name,
      leaderUserId: current.leaderUserId ?? (current.leaderName ? legacyLeaderChoice : null),
      sortOrder: current.sortOrder,
      enabled: current.enabled,
      description: current.description,
    };
  }
  return {
    parentId: presetParentId.value,
    code: '',
    name: '',
    leaderUserId: null,
    sortOrder: 10,
    enabled: true,
    description: '',
  };
}

function openCreate(parentId: string | null = null) {
  editingDepartment.value = null;
  presetParentId.value = parentId;
  drawerContext.value = { mode: 'create' };
  drawerOpen.value = true;
}

function openEdit(node: DepartmentTreeNode) {
  editingDepartment.value = node;
  presetParentId.value = null;
  drawerContext.value = { mode: 'edit', id: node.id };
  drawerOpen.value = true;
}

async function handleSubmit(values: DepartmentFormValues) {
  if (drawerContext.value.mode === 'edit' && editingDepartment.value) {
    await updateDepartment(editingDepartment.value.id, {
      parentId: values.parentId,
      name: values.name.trim(),
      leaderUserId: values.leaderUserId === legacyLeaderChoice ? undefined : values.leaderUserId,
      leaderName:
        values.leaderUserId === legacyLeaderChoice ? editingDepartment.value.leaderName : '',
      sortOrder: values.sortOrder ?? 0,
      enabled: values.enabled,
      description: values.description.trim(),
    });
    toast.success(t('pages.system.departments.messages.updated'));
  } else {
    await createDepartment({
      parentId: values.parentId,
      code: values.code.trim(),
      name: values.name.trim(),
      leaderUserId: values.leaderUserId ?? null,
      leaderName: '',
      sortOrder: values.sortOrder ?? 0,
      enabled: values.enabled,
      description: values.description.trim(),
    });
    toast.success(t('pages.system.departments.messages.created'));
  }
  await props.invalidateDepartmentData();
}

defineExpose({ openCreate, openEdit });
</script>
<template>
  <FormDrawer
    v-model:open="drawerOpen"
    :context="drawerContext"
    :title="
      isEditMode
        ? t('pages.system.departments.drawer.editTitle')
        : t('pages.system.departments.drawer.createTitle')
    "
    :description="t('pages.system.departments.drawer.description')"
    :fields="formFields"
    :load="loadDepartmentForm"
    :submit="handleSubmit"
  />
</template>
