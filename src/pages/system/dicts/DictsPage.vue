<script setup lang="ts">
import { PageContainer } from '@/components/layout';

import { importDictItems, dictColumns, dictImportSchema } from '@/api/imports';
import { computed, shallowRef, useTemplateRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { BookOpenText, LoaderCircle, Pencil, Plus, Search, Trash2 } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  TableImportDialog,
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type DataTableHandle,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import { FormDrawer, type EditorContext, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import {
  dictsQueryKeys,
  createDictItem,
  createDictType,
  deleteDictItem,
  deleteDictType,
  DICT_COLORS,
  listDictItems,
  listDictTypes,
  updateDictItem,
  updateDictType,
  type DictColor,
  type DictItem,
  type DictType,
} from '@/api/dicts';

interface DictItemSearch {
  keyword: string;
  enabledOnly: boolean;
}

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
const runtime = useQueryRuntime();
const itemsTableRef = useTemplateRef<DataTableHandle<DictItem>>('itemsTableRef');

const typeKeyword = shallowRef('');
const selectedTypeId = shallowRef<string | null>(null);

const typeDrawerOpen = shallowRef(false);
const typeDrawerContext = shallowRef<EditorContext>({ mode: 'create' });
// AI modified: keep the confirmed dictionary name while closing, and keep failures retryable.
const deleteTypeOpen = shallowRef(false);
const deletingType = shallowRef(false);
const pendingDeleteType = shallowRef<DictType | null>(null);

const itemDrawerOpen = shallowRef(false);
const itemDrawerContext = shallowRef<EditorContext>({ mode: 'create' });
const itemDictionary = shallowRef<DictType | null>(null);
const editingItem = shallowRef<DictItem | null>(null);

const authContextKey = computed(() => runtime.identity.value?.context ?? '');

const typesQuery = useQuery({
  queryKey: computed(() => [
    ...dictsQueryKeys.types(authContextKey.value),
    typeKeyword.value.trim(),
  ]),
  queryFn: ({ signal }) => listDictTypes({ keyword: typeKeyword.value }, signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const dictTypes = computed(() => typesQuery.data.value?.records ?? []);

watch(
  dictTypes,
  (list) => {
    if (!list.length) {
      selectedTypeId.value = null;
      return;
    }
    if (!selectedTypeId.value || !list.some((item) => item.id === selectedTypeId.value)) {
      selectedTypeId.value = list[0]!.id;
    }
  },
  { immediate: true },
);

const selectedType = computed(
  () => dictTypes.value.find((item) => item.id === selectedTypeId.value) ?? null,
);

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

const itemSearchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.dicts.itemSearch.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.dicts.itemSearch.keywordPlaceholder') },
      },
      {
        name: 'enabledOnly',
        label: t('pages.system.dicts.itemSearch.enabledOnly'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<DictItemSearch>[],
);

const itemSearchDefaults: DictItemSearch = {
  keyword: '',
  enabledOnly: false,
};

const itemColumns = computed<readonly DataTableColumn<DictItem>[]>(() => [
  {
    id: 'label',
    title: t('pages.system.dicts.columns.label'),
    field: 'label',
    minWidth: 140,
  },
  {
    id: 'value',
    title: t('pages.system.dicts.columns.value'),
    field: 'value',
    width: 140,
  },
  {
    id: 'sortOrder',
    title: t('pages.system.dicts.columns.sortOrder'),
    field: 'sortOrder',
    width: 90,
    align: 'right',
  },
  {
    id: 'status',
    title: t('pages.system.dicts.columns.status'),
    field: 'enabled',
    width: 105,
    exportValue: (row) =>
      row.enabled ? t('pages.system.dicts.statusEnabled') : t('pages.system.dicts.statusDisabled'),
  },
  {
    id: 'description',
    title: t('pages.system.dicts.columns.description'),
    field: 'description',
    minWidth: 160,
    emptyText: '—',
  },
  {
    id: 'actions',
    title: t('pages.system.dicts.columns.actions'),
    width: 145,
    fixed: 'right',
    exportable: false,
  },
]);

const itemsQuery = (
  request: TableRequest<DictItemSearch, string | null>,
): TableQuery<DictItem> => ({
  queryKey: [
    ...dictsQueryKeys.items(authContextKey.value),
    request.context ?? '',
    request.search.keyword.trim(),
    request.search.enabledOnly,
    request.page,
    request.pageSize,
  ],
  enabled: Boolean(request.context),
  queryFn: async ({ signal }) => {
    if (!request.context) return { records: [], total: 0 };
    const result = await listDictItems(
      {
        dictTypeId: request.context,
        keyword: request.search.keyword,
        enabledOnly: request.search.enabledOnly,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    );
    return {
      records: result.records,
      total: result.total,
    };
  },
});

function badgeVariant(color: DictColor): 'default' | 'secondary' | 'outline' | 'destructive' {
  if (color === 'secondary' || color === 'outline' || color === 'destructive') return color;
  return 'default';
}

function badgeCustomClass(color: DictColor): string {
  if (color === 'success') {
    return 'border-transparent bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400';
  }
  if (color === 'warning') {
    return 'border-transparent bg-[#fdf5ea] text-[#966222] dark:bg-amber-500/15 dark:text-amber-400';
  }
  return '';
}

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
  const found = dictTypes.value.find((item) => item.id === String(context.id));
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
    selectedTypeId.value = created.id;
    await invalidateDicts();
    toast.success(t('pages.system.dicts.messages.typeCreated'));
    return created;
  }
  const updated = await updateDictType(String(context.id), {
    name: values.name.trim(),
    description: values.description.trim(),
    enabled: values.enabled,
  });
  await invalidateDicts();
  toast.success(t('pages.system.dicts.messages.typeUpdated'));
  return updated;
}

function askDeleteType(dictType: DictType) {
  pendingDeleteType.value = dictType;
  deleteTypeOpen.value = true;
}

async function handleConfirmDeleteType() {
  const target = pendingDeleteType.value;
  if (!target || deletingType.value) return;
  deletingType.value = true;
  try {
    await deleteDictType(target.id);
    deleteTypeOpen.value = false;
    if (selectedTypeId.value === target.id) {
      selectedTypeId.value = null;
    }
    await invalidateDicts();
    toast.success(t('pages.system.dicts.messages.typeDeleted'));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t('common.unknownError'));
  } finally {
    deletingType.value = false;
  }
}

function openCreateItem() {
  itemDictionary.value = selectedType.value;
  editingItem.value = null;
  itemDrawerContext.value = { mode: 'create' };
  itemDrawerOpen.value = true;
}

function openEditItem(item: DictItem) {
  itemDictionary.value = selectedType.value;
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
    await invalidateDicts();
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
  await invalidateDicts();
  toast.success(t('pages.system.dicts.messages.itemUpdated'));
  return updated;
}

async function invalidateDicts() {
  const ctx = authContextKey.value;
  await Promise.all([
    runtime.client.invalidateQueries({ queryKey: dictsQueryKeys.types(ctx) }),
    runtime.client.invalidateQueries({ queryKey: dictsQueryKeys.items(ctx) }),
    runtime.client.invalidateQueries({ queryKey: dictsQueryKeys.options(ctx) }),
  ]);
  await itemsTableRef.value?.refresh();
}

function itemRowActions(row: DictItem): readonly TableRowAction[] {
  return [
    {
      id: 'edit',
      label: t('common.edit'),
      onClick: () => openEditItem(row),
    },
    {
      id: 'delete',
      label: t('pages.system.dicts.actions.delete'),
      variant: 'destructive',
      confirm: {
        title: t('pages.system.dicts.confirm.deleteItemTitle'),
        description: t('pages.system.dicts.confirm.deleteItemDescription', { label: row.label }),
        confirmLabel: t('pages.system.dicts.actions.delete'),
      },
      onClick: async () => {
        await deleteDictItem(row.dictTypeId, row.id);
        await invalidateDicts();
        toast.success(t('pages.system.dicts.messages.itemDeleted'));
      },
    },
  ];
}
</script>

<template>
  <PageContainer
    layout="split"
    as="div"
    class="grid h-auto min-w-0 flex-1 grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]"
  >
    <!-- Left pane: Dictionary Types -->
    <section
      class="flex min-h-0 flex-col rounded-xl border border-border/60 bg-card p-4"
      :aria-label="t('pages.system.dicts.typesRegion')"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-semibold text-foreground">
          {{ t('pages.system.dicts.typesTitle') }}
        </p>
        <Button size="sm" @click="openCreateType">
          <Plus :size="14" aria-hidden="true" />
          {{ t('pages.system.dicts.actions.createType') }}
        </Button>
      </div>

      <div class="relative mt-3">
        <Search
          :size="14"
          class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          :model-value="typeKeyword"
          :placeholder="t('pages.system.dicts.typeSearchPlaceholder')"
          class="h-9 pl-8 text-[13px]"
          @update:model-value="typeKeyword = String($event)"
        />
      </div>

      <div class="mt-3 min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
        <div v-if="typesQuery.isPending.value && !typesQuery.isFetched.value" class="space-y-2">
          <Skeleton class="h-14 w-full rounded-lg" />
          <Skeleton class="h-14 w-full rounded-lg" />
          <Skeleton class="h-14 w-full rounded-lg" />
        </div>

        <div
          v-else-if="typesQuery.isError.value || typesQuery.isPending.value"
          role="alert"
          class="space-y-2 text-sm"
        >
          <p>{{ t('table.loadFailed') }}</p>
          <Button
            size="sm"
            variant="outline"
            :disabled="typesQuery.isFetching.value"
            @click="typesQuery.refetch()"
            >{{ t('common.retry') }}</Button
          >
        </div>
        <div
          v-else-if="!dictTypes.length"
          class="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-muted-foreground"
        >
          <BookOpenText :size="22" class="opacity-60" aria-hidden="true" />
          <p>{{ t('pages.system.dicts.emptyTypes') }}</p>
        </div>

        <ul
          v-else
          class="space-y-1.5"
          role="listbox"
          :aria-label="t('pages.system.dicts.typesTitle')"
        >
          <li v-for="dictType in dictTypes" :key="dictType.id">
            <div
              class="group flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors"
              :class="
                selectedTypeId === dictType.id
                  ? 'border-primary/40 bg-accent/60'
                  : 'border-transparent hover:bg-muted/60'
              "
            >
              <Button
                variant="ghost"
                type="button"
                role="option"
                :aria-selected="selectedTypeId === dictType.id"
                class="h-auto min-w-0 flex-1 flex-col items-start gap-1 p-0 text-left hover:bg-transparent"
                @click="selectedTypeId = dictType.id"
              >
                <div class="flex w-full items-center gap-1.5">
                  <span class="truncate text-[13px] font-medium text-foreground">
                    {{ dictType.name }}
                  </span>
                  <Badge variant="secondary" class="px-1.5 py-0 text-[10px] tabular-nums">
                    {{ dictType.itemCount }}
                  </Badge>
                  <Badge v-if="!dictType.enabled" variant="outline" class="px-1.5 py-0 text-[10px]">
                    {{ t('pages.system.dicts.statusDisabled') }}
                  </Badge>
                </div>
                <span class="truncate font-mono text-[11px] text-muted-foreground">
                  {{ dictType.code }}
                </span>
              </Button>

              <div class="flex shrink-0 items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  :aria-label="`${t('common.edit')} ${dictType.name}`"
                  @click="openEditType(dictType)"
                >
                  <Pencil :size="13" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  class="text-destructive hover:text-destructive"
                  :disabled="dictType.isSystem"
                  :aria-label="`${t('pages.system.dicts.actions.delete')} ${dictType.name}`"
                  @click="askDeleteType(dictType)"
                >
                  <Trash2 :size="13" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- Right pane: Dictionary Items -->
    <div class="flex min-h-0 min-w-0 flex-col">
      <DataTable
        v-if="selectedType"
        ref="itemsTableRef"
        fill-height
        class="min-w-0 rounded-xl bg-card text-[13px]"
        table-id="system-dict-items"
        :label="t('pages.system.dicts.itemsTitle')"
        :query-context="selectedTypeId"
        :query="itemsQuery"
        :columns="itemColumns"
        :search-fields="itemSearchFields"
        :search-defaults="itemSearchDefaults"
        search-summary
        :page-size="20"
        :page-size-options="[10, 20, 50]"
      >
        <template #toolbar>
          <div
            class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 max-md:basis-full"
          >
            <div class="flex min-w-0 items-center gap-2">
              <p class="truncate text-sm font-semibold text-foreground">{{ selectedType.name }}</p>
              <Badge variant="outline" class="font-mono text-[11px]">{{ selectedType.code }}</Badge>
            </div>
            <TableImportDialog
              :key="selectedType.id"
              :columns="dictColumns"
              :schema="dictImportSchema"
              unique-key="value"
              :on-import="(rows) => importDictItems(selectedType!.id, rows)"
              @imported="invalidateDicts"
            />
            <Button size="sm" @click="openCreateItem">
              <Plus :size="14" aria-hidden="true" />
              {{ t('pages.system.dicts.actions.createItem') }}
            </Button>
          </div>
        </template>

        <template #cell-label="{ row }">
          <Badge :variant="badgeVariant(row.color)" :class="badgeCustomClass(row.color)">
            {{ row.label }}
          </Badge>
        </template>

        <template #cell-value="{ row }">
          <span class="font-mono text-xs text-foreground">{{ row.value }}</span>
        </template>

        <template #cell-sortOrder="{ row }">
          <span class="font-mono text-xs tabular-nums text-muted-foreground">{{
            row.sortOrder
          }}</span>
        </template>

        <template #cell-status="{ row }">
          <span
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium"
            :class="
              row.enabled
                ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
                : 'bg-secondary text-muted-foreground'
            "
          >
            <span
              class="size-1.5 rounded-full"
              :class="row.enabled ? 'bg-[#3c9a6c] dark:bg-emerald-400' : 'bg-current opacity-60'"
              aria-hidden="true"
            />
            {{
              row.enabled
                ? t('pages.system.dicts.statusEnabled')
                : t('pages.system.dicts.statusDisabled')
            }}
          </span>
        </template>

        <template #cell-actions="{ row }">
          <TableRowActions :actions="itemRowActions(row)" :row-label="row.label" />
        </template>
      </DataTable>

      <div
        v-else
        class="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-border/60 bg-card p-8 text-center text-sm text-muted-foreground"
      >
        <BookOpenText :size="26" class="opacity-60" aria-hidden="true" />
        <p>{{ t('pages.system.dicts.selectTypeHint') }}</p>
      </div>
    </div>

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

    <AlertDialog
      :open="deleteTypeOpen"
      @update:open="(open) => !deletingType && (deleteTypeOpen = open)"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('pages.system.dicts.confirm.deleteTypeTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>
            {{
              t('pages.system.dicts.confirm.deleteTypeDescription', {
                name: pendingDeleteType?.name ?? '',
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deletingType">{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" :disabled="deletingType" @click="handleConfirmDeleteType">
            <LoaderCircle v-if="deletingType" class="size-4 animate-spin" aria-hidden="true" />
            {{ t('pages.system.dicts.actions.delete') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </PageContainer>
</template>
