<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { FileText, Image as ImageIcon, Upload } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { useQuery } from '@tanstack/vue-query';
import { getPublicSettings } from '@/api/settings';
import { useTabModal } from '@/composables/use-tab-lifecycle';
import FilePreviewDialog from './FilePreviewDialog.vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { confirmWrite, writeFingerprint } from '@/query/confirmed-write';
import { hasWriteReceipt } from '@/api/auth';
import { useQueryRuntime } from '@/query/runtime';
import { deleteStoredFile, listStoredFiles, uploadStoredFile, type StoredFile } from '@/api/files';

interface FileSearch {
  keyword: string;
  category: string | null;
}

const { t } = useAppI18n();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const uploadDialogOpen = shallowRef(false);
const activeUpload = shallowRef<AbortController | null>(null);
const policyQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'public-settings']),
  queryFn: ({ signal }) => getPublicSettings(signal),
  enabled: computed(() => !!authContextKey.value && uploadDialogOpen.value),
  staleTime: 0,
});
const policy = computed(() => policyQuery.data.value?.upload);
const isUploading = computed(() => activeUpload.value !== null);
const remainingFiles = shallowRef<File[]>([]);
const uploadFailure = shallowRef('');
const uploadProgress = shallowRef(0);
function clearUploadFeedback() {
  remainingFiles.value = [];
  uploadFailure.value = '';
  uploadProgress.value = 0;
}
function openUpload() {
  clearUploadFeedback();
  uploadDialogOpen.value = true;
}

// AI modified: discard the old account's queue and stop in-flight transfers on exit.
function cancelUploads() {
  activeUpload.value?.abort();
  activeUpload.value = null;
  clearUploadFeedback();
}
onScopeDispose(cancelUploads);
watch(runtime.generation, cancelUploads, { flush: 'sync' });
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
    authContextKey.value,
    'system-files',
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

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

async function handleFilesSelected(files: File[]) {
  const authContext = authContextKey.value;
  const uploadPolicy = policy.value;
  if (!authContext || !files.length || isUploading.value || !uploadPolicy) return;
  // AI modified: reject the batch before hashing or uploading any files so it can be reselected safely.
  const oversizedFile = files.find((file) => file.size > uploadPolicy.maxFileSizeMb * 1024 * 1024);
  if (oversizedFile) {
    remainingFiles.value = [];
    uploadFailure.value = t('pages.system.files.fileTooLarge', {
      name: oversizedFile.name,
      limit: uploadPolicy.maxFileSizeMb,
    });
    return;
  }
  const unsupported = files.find(
    (file) => !uploadPolicy.allowedMimeTypes.includes(file.type.toLowerCase()),
  );
  if (unsupported) {
    remainingFiles.value = [];
    uploadFailure.value = t('pages.system.files.typeNotAllowed', { name: unsupported.name });
    return;
  }
  const batch = new AbortController();
  activeUpload.value = batch;
  remainingFiles.value = [];
  uploadFailure.value = '';
  uploadProgress.value = 0;
  let uploadedCount = 0;
  try {
    for (const file of files) {
      batch.signal.throwIfAborted();
      await confirmWrite(
        runtime,
        'upload-file',
        async () =>
          writeFingerprint(JSON.stringify([file.name, file.type, await writeFingerprint(file)])),
        (operationId) =>
          uploadStoredFile(file, {
            operationId,
            authContext,
            signal: batch.signal,
            onProgress: (percent) => {
              if (!batch.signal.aborted)
                uploadProgress.value = Math.round(
                  ((uploadedCount + percent / 100) / files.length) * 100,
                );
            },
          }),
        (id, context) => hasWriteReceipt('upload-file', id, context),
      );
      uploadedCount++;
    }
  } catch (error) {
    if (batch.signal.aborted) return;
    // AI modified: retry only the unconfirmed file and the files that have not started.
    remainingFiles.value = files.slice(uploadedCount);
    uploadFailure.value = t('pages.system.files.uploadIncomplete', {
      count: uploadedCount,
      total: files.length,
      name: remainingFiles.value[0]?.name ?? '',
      reason: error instanceof Error ? error.message : t('pages.system.files.uploadFailed'),
    });
  } finally {
    // AI modified: an interrupted request may have reached storage before its response was lost.
    await runtime.client.invalidateQueries({
      queryKey: [authContext, 'system-files'],
      refetchType: batch.signal.aborted ? 'none' : 'active',
    });
    if (activeUpload.value === batch) activeUpload.value = null;
  }
  if (batch.signal.aborted || uploadedCount !== files.length) return;
  toast.success(t('pages.system.files.uploadSuccess', { count: uploadedCount }));
  uploadDialogOpen.value = false;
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
  const queryKey = [authContextKey.value, 'system-files'];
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
  <div class="mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-4">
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
          <Button size="sm" class="gap-1.5" @click="openUpload">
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

    <Dialog
      :open="uploadDialogOpen"
      @update:open="
        (open) => {
          if (!isUploading) uploadDialogOpen = open;
        }
      "
    >
      <DialogContent
        class="sm:max-w-md"
        :show-close-button="!isUploading"
        @close-auto-focus="!uploadDialogOpen && clearUploadFeedback()"
      >
        <DialogHeader>
          <DialogTitle>{{ t('pages.system.files.uploadDialogTitle') }}</DialogTitle>
          <DialogDescription>
            {{
              policy
                ? t('pages.system.files.uploadDialogDescription', { limit: policy.maxFileSizeMb })
                : t('pages.system.files.uploadPolicy')
            }}
          </DialogDescription>
        </DialogHeader>
        <div class="space-y-3 py-2">
          <FileUploadTrigger
            :accept="policy?.allowedMimeTypes.join(',')"
            :multiple="true"
            :disabled="isUploading || !policy || policyQuery.isFetching.value"
            :label="t('pages.system.files.dropzoneLabel')"
            :hint="t('pages.system.files.dropzoneHint')"
            @files-selected="handleFilesSelected"
          />
          <div
            v-if="
              policyQuery.isError.value ||
              (policyQuery.isPending.value && policyQuery.isFetched.value)
            "
            class="flex items-center justify-between gap-2"
          >
            <p role="alert" class="text-sm text-destructive">
              {{ t('pages.system.files.policyFailed') }}
            </p>
            <Button
              variant="outline"
              size="sm"
              :disabled="policyQuery.isFetching.value"
              @click="policyQuery.refetch()"
              >{{ t('common.retry') }}</Button
            >
          </div>
          <div v-if="uploadFailure" class="space-y-2">
            <p role="alert" class="text-sm text-destructive">{{ uploadFailure }}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="isUploading"
              v-if="remainingFiles.length"
              @click="handleFilesSelected(remainingFiles)"
              >{{ t('common.retry') }}</Button
            >
          </div>
          <div v-if="isUploading" class="space-y-1.5">
            <div class="flex items-center justify-between text-xs text-muted-foreground">
              <span>{{ t('pages.system.files.uploading') }}</span>
              <span class="font-mono">{{ uploadProgress }}%</span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                class="h-full bg-primary transition-all duration-150"
                :style="{ width: `${uploadProgress}%` }"
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" :disabled="isUploading" @click="uploadDialogOpen = false">
            {{ t('common.close') }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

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
  </div>
</template>
