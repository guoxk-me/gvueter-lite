<script setup lang="ts">
import FileUploadDialog from './FileUploadDialog.vue';
import { PageContainer } from '@/components/layout';
import { formatBytes, formatDateTime } from '@/utils';
import { computed, shallowRef, watch } from 'vue';
import { FileText, Image as ImageIcon, Upload } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { useTabModal } from '@/composables/use-tab-lifecycle';
import FilePreviewDialog from './FilePreviewDialog.vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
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
import { filesQueryKeys, deleteStoredFile, listStoredFiles, type StoredFile } from '@/api/files';

interface FileSearch {
  keyword: string;
  category: string | null;
}

const { t } = useAppI18n();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const uploadDialogOpen = shallowRef(false);
const previewOpen = shallowRef(false);
const previewFile = shallowRef<StoredFile | null>(null);

useTabModal(computed(() => uploadDialogOpen.value || previewOpen.value));
watch(
  runtime.generation,
  () => {
    previewOpen.value = false;
    previewFile.value = null;
    uploadDialogOpen.value = false;
  },
  { flush: 'sync' },
);
const categoryOptions = computed(() => [
  { label: t('pages.system.files.categories.image'), value: 'image' },
  { label: t('pages.system.files.categories.document'), value: 'document' },
  { label: t('pages.system.files.categories.general'), value: 'general' },
]);

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.files.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.files.search.keywordPlaceholder') },
      },
      {
        name: 'category',
        label: t('pages.system.files.search.category'),
        control: 'select',
        props: {
          options: categoryOptions.value,
          placeholder: t('pages.system.files.search.categoryPlaceholder'),
          nullable: true,
        },
      },
    ] as const satisfies readonly FormField<FileSearch>[],
);

const searchDefaults: FileSearch = {
  keyword: '',
  category: null,
};

const columns = computed<readonly DataTableColumn<StoredFile>[]>(() => [
  {
    id: 'originalName',
    title: t('pages.system.files.columns.name'),
    field: 'originalName',
    minWidth: 240,
  },
  {
    id: 'category',
    title: t('pages.system.files.columns.category'),
    field: 'category',
    width: 110,
    exportValue: (row) => getCategoryLabel(row.category),
  },
  {
    id: 'mimeType',
    title: t('pages.system.files.columns.mimeType'),
    field: 'mimeType',
    width: 160,
  },
  {
    id: 'sizeBytes',
    title: t('pages.system.files.columns.size'),
    field: 'sizeBytes',
    width: 100,
    exportValue: (row) => formatBytes(row.sizeBytes),
  },
  {
    id: 'uploaderName',
    title: t('pages.system.files.columns.uploader'),
    field: 'uploaderName',
    width: 120,
  },
  {
    id: 'createdAt',
    title: t('pages.system.files.columns.time'),
    field: 'createdAt',
    width: 165,
    exportValue: (row) => formatDateTime(row.createdAt),
  },
  {
    id: 'actions',
    title: t('common.actions'),
    width: 180,
    // AI modified: use the shared table's fixed-column setting.
    fixed: 'right',
    hideable: false,
    exportable: false,
  },
]);

const query = (request: TableRequest<FileSearch, undefined>): TableQuery<StoredFile> => ({
  queryKey: [
    ...filesQueryKeys.list(authContextKey.value),
    request.search.keyword.trim(),
    request.search.category ?? '',
    request.page,
    request.pageSize,
  ],
  queryFn: async ({ signal }) => {
    const result = await listStoredFiles(
      {
        keyword: request.search.keyword,
        category: request.search.category ?? undefined,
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

function getCategoryLabel(category: string): string {
  if (category === 'image') return t('pages.system.files.categories.image');
  if (category === 'document') return t('pages.system.files.categories.document');
  if (category === 'general') return t('pages.system.files.categories.general');
  return category;
}

async function copyFileUrl(row: StoredFile) {
  try {
    const absoluteUrl = new URL(row.url, window.location.origin).toString();
    await navigator.clipboard.writeText(absoluteUrl);
    toast.success(t('pages.system.files.copySuccess'));
  } catch {
    toast.error(t('pages.system.files.copyFailed'));
  }
}

function downloadFile(row: StoredFile) {
  window.open(row.downloadUrl, '_blank', 'noopener,noreferrer');
}

async function handleDelete(row: StoredFile) {
  const queryKey = filesQueryKeys.list(authContextKey.value);
  try {
    await deleteStoredFile(row.id);
    if (queryKey[0] !== authContextKey.value) return;
    toast.success(t('pages.system.files.deleteSuccess'));
    // AI modified: revisiting a cached filter must not briefly display the deleted file.
    runtime.client.removeQueries({ queryKey, type: 'inactive' });
    await runtime.client.invalidateQueries({ queryKey });
  } catch {
    toast.error(t('pages.system.files.deleteFailed'));
  }
}

function getRowActions(row: StoredFile): readonly TableRowAction[] {
  return [
    {
      id: 'preview',
      label: t('pages.system.files.actions.preview'),
      onClick: () => {
        previewFile.value = row;
        previewOpen.value = true;
      },
    },
    {
      id: 'download',
      label: t('pages.system.files.actions.download'),
      onClick: () => downloadFile(row),
    },
    {
      id: 'copy',
      label: t('pages.system.files.actions.copyUrl'),
      onClick: () => copyFileUrl(row),
    },
    {
      id: 'delete',
      label: t('common.delete'),
      variant: 'destructive',
      confirm: {
        title: t('pages.system.files.deleteConfirmTitle'),
        description: t('pages.system.files.deleteConfirmDescription', {
          name: row.originalName,
        }),
        confirmLabel: t('common.delete'),
      },
      onClick: () => handleDelete(row),
    },
  ];
}
</script>

<template>
  <PageContainer as="div">
    <DataTable
      fill-height
      class="min-w-0 rounded-xl bg-card text-[13px]"
      table-id="system-files"
      :label="t('nav.pages.files')"
      :query="query"
      :columns="columns"
      :search-fields="searchFields"
      :search-defaults="searchDefaults"
      search-summary
      :page-size="20"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar>
        <div class="flex min-w-0 flex-1 items-center justify-between gap-3 max-md:basis-full">
          <p class="shrink-0 text-sm font-semibold">{{ t('nav.pages.files') }}</p>
          <Button size="sm" class="gap-1.5" @click="uploadDialogOpen = true">
            <Upload class="size-4" aria-hidden="true" />
            <span>{{ t('pages.system.files.uploadButton') }}</span>
          </Button>
        </div>
      </template>

      <template #cell-originalName="{ row }">
        <div class="flex min-w-0 items-center gap-2.5">
          <div
            class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border/60 bg-muted/40 text-muted-foreground"
          >
            <ImageIcon v-if="row.mimeType.startsWith('image/')" class="size-4" aria-hidden="true" />
            <FileText v-else class="size-4" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <p class="truncate font-medium text-foreground">{{ row.originalName }}</p>
            <p class="truncate font-mono text-[11px] text-muted-foreground">
              SHA256: {{ row.sha256.slice(0, 12) }}
            </p>
          </div>
        </div>
      </template>

      <template #cell-category="{ row }">
        <Badge variant="secondary">{{ getCategoryLabel(row.category) }}</Badge>
      </template>

      <template #cell-mimeType="{ row }">
        <span class="font-mono text-xs text-muted-foreground">{{ row.mimeType }}</span>
      </template>

      <template #cell-sizeBytes="{ row }">
        <span class="font-mono text-xs text-muted-foreground">
          {{ formatBytes(row.sizeBytes) }}
        </span>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="font-mono text-xs text-muted-foreground">
          {{ formatDateTime(row.createdAt) }}
        </span>
      </template>

      <template #cell-actions="{ row }">
        <TableRowActions :actions="getRowActions(row)" :row-label="row.originalName" />
      </template>
    </DataTable>

    <FileUploadDialog v-model:open="uploadDialogOpen" />
    <FilePreviewDialog
      v-if="previewFile"
      :key="previewFile.id"
      :open="previewOpen"
      :file="previewFile"
      :size-label="formatBytes(previewFile.sizeBytes)"
      @close="previewOpen = false"
      @closed="!previewOpen && (previewFile = null)"
      @copy-link="copyFileUrl(previewFile)"
      @download="downloadFile(previewFile)"
    />
  </PageContainer>
</template>
