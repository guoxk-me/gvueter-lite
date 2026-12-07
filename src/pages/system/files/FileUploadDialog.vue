<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { toast } from 'vue-sonner';
import { useQuery } from '@tanstack/vue-query';
import { settingsQueryKeys, getPublicSettings } from '@/api/settings';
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
import { useAppI18n } from '@/locales';
import { confirmWrite, writeFingerprint } from '@/query/confirmed-write';
import { hasWriteReceipt } from '@/api/auth';
import { useQueryRuntime } from '@/query/runtime';
import { filesQueryKeys, uploadStoredFile } from '@/api/files';

// AI modified: Keep the upload queue and its cancellation lifecycle in the same component.
const { t } = useAppI18n();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const uploadDialogOpen = defineModel<boolean>('open', { required: true });
const activeUpload = shallowRef<AbortController | null>(null);
const policyQuery = useQuery({
  queryKey: computed(() => settingsQueryKeys.publicSite(authContextKey.value)),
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
// AI modified: reopening during the exit animation starts with a fresh file selection.
watch(uploadDialogOpen, (open) => {
  if (open) clearUploadFeedback();
});
// AI modified: discard the old account's queue and stop in-flight transfers on exit.
function cancelUploads() {
  activeUpload.value?.abort();
  activeUpload.value = null;
  clearUploadFeedback();
}
onScopeDispose(cancelUploads);
watch(runtime.generation, cancelUploads, { flush: 'sync' });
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
      queryKey: filesQueryKeys.list(authContext),
      refetchType: batch.signal.aborted ? 'none' : 'active',
    });
    if (activeUpload.value === batch) activeUpload.value = null;
  }
  if (batch.signal.aborted || uploadedCount !== files.length) return;
  toast.success(t('pages.system.files.uploadSuccess', { count: uploadedCount }));
  uploadDialogOpen.value = false;
}
</script>

<template>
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
</template>
