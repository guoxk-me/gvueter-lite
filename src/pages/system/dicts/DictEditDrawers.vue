<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { FormDrawer, type EditorContext, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import {
  createDictItem,
  createDictType,
  DICT_COLORS,
  updateDictItem,
  updateDictType,
  type DictColor,
  type DictItem,
  type DictType,
} from '@/api/dicts';

const props = defineProps<{
  dictTypes: readonly DictType[];
  selectedType: DictType | null;
  invalidateDicts: () => Promise<void>;
}>();
const emit = defineEmits<{ select: [id: string] }>();
interface DictTypeFormValues {
  code: string;
  name: string;
  description: string;
  enabled: boolean;
}

interface DictItemFormValues {
  label: string;
  value: string;
  sortOrder: number | null;
  color: DictColor;
  enabled: boolean;
  description: string;
}

const { t } = useAppI18n();
const typeDrawerOpen = shallowRef(false);
const typeDrawerContext = shallowRef<EditorContext>({ mode: 'create' });
// AI modified: keep the confirmed dictionary name while closing, and keep failures retryable.
const itemDrawerOpen = shallowRef(false);
const itemDrawerContext = shallowRef<EditorContext>({ mode: 'create' });
const itemDictionary = shallowRef<DictType | null>(null);
const editingItem = shallowRef<DictItem | null>(null);
const isEditTypeMode = computed(() => typeDrawerContext.value.mode === 'edit');
const isEditItemMode = computed(() => itemDrawerContext.value.mode === 'edit');

const typeFormFields = computed(
  () =>
    [
      {
        name: 'code',
        label: t('pages.system.dicts.typeForm.code'),
        control: 'input',
        disabled: () => isEditTypeMode.value,
        submitWhenDisabled: true,
        description: t('pages.system.dicts.typeForm.codeHint'),
        rule: z
          .string()
          .trim()
          .regex(/^[a-z][a-z0-9_-]{1,63}$/, t('pages.system.dicts.typeForm.codeRule')),
        props: { placeholder: t('pages.system.dicts.typeForm.codePlaceholder') },
      },
      {
        name: 'name',
        label: t('pages.system.dicts.typeForm.name'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.dicts.typeForm.nameRequired'))
          .max(64, t('pages.system.dicts.typeForm.nameMax')),
        props: { placeholder: t('pages.system.dicts.typeForm.namePlaceholder') },
      },
      {
        name: 'description',
        label: t('pages.system.dicts.typeForm.description'),
        control: 'textarea',
        props: {
          placeholder: t('pages.system.dicts.typeForm.descriptionPlaceholder'),
          rows: 3,
        },
      },
      {
        name: 'enabled',
        label: t('pages.system.dicts.typeForm.enabled'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<DictTypeFormValues>[],
);

const colorOptions = computed(() =>
  DICT_COLORS.map((color) => ({
    label: t(`pages.system.dicts.colors.${color}`),
    value: color,
  })),
);

const itemFormFields = computed(
  () =>
    [
      {
        name: 'label',
        label: t('pages.system.dicts.itemForm.label'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.dicts.itemForm.labelRequired'))
          .max(64, t('pages.system.dicts.itemForm.labelMax')),
        props: { placeholder: t('pages.system.dicts.itemForm.labelPlaceholder') },
      },
      {
        name: 'value',
        label: t('pages.system.dicts.itemForm.value'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.dicts.itemForm.valueRequired'))
          .max(64, t('pages.system.dicts.itemForm.valueMax')),
        props: { placeholder: t('pages.system.dicts.itemForm.valuePlaceholder') },
      },
      {
        name: 'sortOrder',
        label: t('pages.system.dicts.itemForm.sortOrder'),
        control: 'number',
        props: { min: -9999, max: 9999, step: 10 },
      },
      {
        name: 'color',
        label: t('pages.system.dicts.itemForm.color'),
        control: 'select',
        props: { options: colorOptions.value },
      },
      {
        name: 'enabled',
        label: t('pages.system.dicts.itemForm.enabled'),
        control: 'switch',
      },
      {
        name: 'description',
        label: t('pages.system.dicts.itemForm.description'),
        control: 'textarea',
        props: {
          placeholder: t('pages.system.dicts.itemForm.descriptionPlaceholder'),
          rows: 2,
        },
      },
    ] as const satisfies readonly FormField<DictItemFormValues>[],
);

function openCreateType() {
  typeDrawerContext.value = { mode: 'create' };
  typeDrawerOpen.value = true;
}

function openEditType(dictType: DictType) {
  typeDrawerContext.value = { mode: 'edit', id: dictType.id };
  typeDrawerOpen.value = true;
}

function loadTypeForm(context: EditorContext): DictTypeFormValues {
  if (context.mode === 'create') {
    return { code: '', name: '', description: '', enabled: true };
  }
  const found = props.dictTypes.find((item) => item.id === String(context.id));
  return {
    code: found?.code ?? '',
    name: found?.name ?? '',
    description: found?.description ?? '',
    enabled: found?.enabled ?? true,
  };
}

async function submitTypeForm(values: DictTypeFormValues, context: EditorContext) {
  if (context.mode === 'create') {
    const created = await createDictType({
      code: values.code.trim(),
      name: values.name.trim(),
      description: values.description.trim(),
      enabled: values.enabled,
    });
    emit('select', created.id);
    await props.invalidateDicts();
    toast.success(t('pages.system.dicts.messages.typeCreated'));
    return created;
  }
  const updated = await updateDictType(String(context.id), {
    name: values.name.trim(),
    description: values.description.trim(),
    enabled: values.enabled,
  });
  await props.invalidateDicts();
  toast.success(t('pages.system.dicts.messages.typeUpdated'));
  return updated;
}

function openCreateItem() {
  itemDictionary.value = props.selectedType;
  editingItem.value = null;
  itemDrawerContext.value = { mode: 'create' };
  itemDrawerOpen.value = true;
}

function openEditItem(item: DictItem) {
  itemDictionary.value = props.selectedType;
  editingItem.value = item;
  itemDrawerContext.value = { mode: 'edit', id: item.id };
  itemDrawerOpen.value = true;
}

function loadItemForm(context: EditorContext): DictItemFormValues {
  if (context.mode === 'create') {
    return {
      label: '',
      value: '',
      sortOrder: ((itemDictionary.value?.itemCount ?? 0) + 1) * 10,
      color: 'default',
      enabled: true,
      description: '',
    };
  }
  const item = editingItem.value;
  return {
    label: item?.label ?? '',
    value: item?.value ?? '',
    sortOrder: item?.sortOrder ?? 0,
    color: item?.color ?? 'default',
    enabled: item?.enabled ?? true,
    description: item?.description ?? '',
  };
}

async function submitItemForm(values: DictItemFormValues, context: EditorContext) {
  const typeId = itemDictionary.value?.id;
  if (!typeId) throw new Error(t('pages.system.dicts.selectTypeHint'));
  if (context.mode === 'create') {
    const created = await createDictItem(typeId, {
      label: values.label.trim(),
      value: values.value.trim(),
      sortOrder: values.sortOrder ?? 0,
      color: values.color,
      enabled: values.enabled,
      description: values.description.trim(),
    });
    await props.invalidateDicts();
    toast.success(t('pages.system.dicts.messages.itemCreated'));
    return created;
  }
  const updated = await updateDictItem(typeId, String(context.id), {
    label: values.label.trim(),
    value: values.value.trim(),
    sortOrder: values.sortOrder ?? 0,
    color: values.color,
    enabled: values.enabled,
    description: values.description.trim(),
  });
  await props.invalidateDicts();
  toast.success(t('pages.system.dicts.messages.itemUpdated'));
  return updated;
}

// AI modified: snapshot the selected dictionary when a picker opens.
defineExpose({ openCreateItem, openEditItem, openCreateType, openEditType });
</script>
<template>
  <FormDrawer
    v-model:open="typeDrawerOpen"
    :context="typeDrawerContext"
    :title="
      isEditTypeMode
        ? t('pages.system.dicts.drawer.editTypeTitle')
        : t('pages.system.dicts.drawer.createTypeTitle')
    "
    :description="t('pages.system.dicts.drawer.typeDescription')"
    :fields="typeFormFields"
    :load="loadTypeForm"
    :submit="submitTypeForm"
  />

  <FormDrawer
    v-model:open="itemDrawerOpen"
    :context="itemDrawerContext"
    :title="
      isEditItemMode
        ? t('pages.system.dicts.drawer.editItemTitle')
        : t('pages.system.dicts.drawer.createItemTitle')
    "
    :description="
      t('pages.system.dicts.drawer.itemDescription', { name: itemDictionary?.name ?? '' })
    "
    :fields="itemFormFields"
    :load="loadItemForm"
    :submit="submitItemForm"
  />
</template>
