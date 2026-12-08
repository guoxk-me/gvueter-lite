<script setup lang="ts">
import { PageContainer } from '@/components/layout';
import { importDictItems, dictColumns, dictImportSchema } from '@/api/imports';
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { BookOpenText, Plus } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  TableImportDialog,
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import type { FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import {
  dictsQueryKeys,
  deleteDictItem,
  listDictItems,
  listDictTypes,
  type DictColor,
  type DictItem,
} from '@/api/dicts';
import DictSortEditor from './DictSortEditor.vue';
import DictTypeSidebar from './DictTypeSidebar.vue';
import DictEditDrawers from './DictEditDrawers.vue';
interface DictItemSearch {
  keyword: string;
  enabledOnly: boolean;
}

const { t } = useAppI18n();
const runtime = useQueryRuntime();

const typeKeyword = shallowRef('');
const selectedTypeId = shallowRef<string | null>(null);

const editor = useTemplateRef('editor');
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
    return listDictItems(
      {
        dictTypeId: request.context,
        keyword: request.search.keyword,
        enabledOnly: request.search.enabledOnly,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    );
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

async function invalidateDicts() {
  const ctx = authContextKey.value;
  await Promise.all([
    runtime.client.invalidateQueries({ queryKey: dictsQueryKeys.types(ctx) }),
    runtime.client.invalidateQueries({ queryKey: dictsQueryKeys.items(ctx) }),
    runtime.client.invalidateQueries({ queryKey: dictsQueryKeys.options(ctx) }),
  ]);
}

async function selectCreatedType(id: string) {
  // AI modified: refresh the unfiltered directory before selecting the newly created type.
  typeKeyword.value = '';
  await nextTick();
  await invalidateDicts();
  selectedTypeId.value = id;
}

function itemRowActions(row: DictItem): readonly TableRowAction[] {
  return [
    {
      id: 'edit',
      label: t('common.edit'),
      onClick: () => editor.value?.openEditItem(row),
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
    <DictTypeSidebar
      v-model:keyword="typeKeyword"
      v-model:selected="selectedTypeId"
      :dict-types="dictTypes"
      :invalidate-dicts="invalidateDicts"
      @create="editor?.openCreateType()"
      @edit="editor?.openEditType($event)"
      :is-loading="typesQuery.isPending.value && !typesQuery.isFetched.value"
      :has-error="typesQuery.isError.value || typesQuery.isPending.value"
      :is-fetching="typesQuery.isFetching.value"
      @retry="typesQuery.refetch()"
    />
    <!-- Right pane: Dictionary Items -->
    <div class="flex min-h-0 min-w-0 flex-col">
      <DataTable
        v-if="selectedType"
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
            <Button size="sm" @click="editor?.openCreateItem()">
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
          <DictSortEditor :key="row.id" :entry="row" @saved="invalidateDicts" />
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

    <DictEditDrawers
      ref="editor"
      :dict-types="dictTypes"
      :selected-type="selectedType"
      :invalidate-dicts="invalidateDicts"
      :select-created-type="selectCreatedType"
    />
  </PageContainer>
</template>
