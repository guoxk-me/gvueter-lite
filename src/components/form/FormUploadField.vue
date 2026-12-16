<script setup lang="ts">
// AI modified: protocol-decoupled File/Image Upload control with progress, abort, retry, size/count validation, and draft-pending submit lock.
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { FileText, Image as ImageIcon, RotateCw, Trash2, X } from '@lucide/vue';

import ImageThumbnail from '@/components/media/ImageThumbnail.vue';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import { useAppI18n } from '@/locales';
import type { FieldControlContext } from './SchemaFieldControl.vue';
import type { UploadedFileItem } from './types';

interface PendingUploadEntry {
  readonly localId: string;
  readonly file: File;
  readonly name: string;
  readonly size: number;
  readonly previewUrl?: string;
  readonly status: 'uploading' | 'error';
  readonly percent: number;
  readonly errorMessage?: string;
  readonly controller: AbortController;
}

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldControlContext<readonly UploadedFileItem[]>;
    upload: (
      file: File,
      context: { signal: AbortSignal; onProgress: (percent: number) => void },
    ) => Promise<UploadedFileItem>;
    accept?: string;
    maxSize?: number;
    maxCount?: number;
    multiple?: boolean;
    compact?: boolean;
    listType?: 'list' | 'picture';
    label?: string;
    hint?: string;
  }>(),
  {
    multiple: true,
    listType: 'list',
  },
);

const triggerRef = useTemplateRef<{ focus: () => void }>('triggerRef');
const pendingItems = shallowRef<readonly PendingUploadEntry[]>([]);
const completedUploads = new Map<string, UploadedFileItem>();
const localValidationError = shallowRef('');
let localSeq = 0;

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const resolvedLabel = computed(() => props.label ?? t('form.upload.label'));
const resolvedHint = computed(() => props.hint ?? t('form.upload.hint'));
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

// AI modified: unresolved uploads stay dirty until the user retries or removes them.
const hasPendingUploads = computed(() => pendingItems.value.length > 0);

const reachedMaxCount = computed(
  () =>
    props.maxCount !== undefined &&
    props.context.value.length + pendingItems.value.length >= props.maxCount,
);

watch(hasPendingUploads, (pending) => props.context.setDraftPending(pending), { flush: 'sync' });

// AI modified: invalidate local uploads even when reset leaves the saved file list unchanged.
watch(() => props.context.draftRevision(), clearPendingUploads);
watch(isDisabled, (disabled) => {
  if (!disabled) commitCompletedUploads();
});

function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function matchesAccept(file: File, accept?: string): boolean {
  if (!accept) return true;
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (!rules.length) return true;
  const fileName = file.name.toLowerCase();
  const mimeType = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith('.')) return fileName.endsWith(rule);
    if (rule.endsWith('/*')) return mimeType.startsWith(rule.slice(0, -1));
    return mimeType === rule;
  });
}

function updatePending(localId: string, updater: (item: PendingUploadEntry) => PendingUploadEntry) {
  pendingItems.value = pendingItems.value.map((item) =>
    item.localId === localId ? updater(item) : item,
  );
}

function removePending(localId: string) {
  const target = pendingItems.value.find((item) => item.localId === localId);
  if (target) {
    target.controller.abort();
    if (target.previewUrl) URL.revokeObjectURL(target.previewUrl);
  }
  completedUploads.delete(localId);
  pendingItems.value = pendingItems.value.filter((item) => item.localId !== localId);
}

function clearPendingUploads() {
  for (const entry of pendingItems.value) {
    entry.controller.abort();
    if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
  }
  completedUploads.clear();
  pendingItems.value = [];
  localValidationError.value = '';
}

function commitCompletedUploads() {
  if (isDisabled.value || !completedUploads.size) return;
  // AI modified: use the live file list and keep completed uploads queued while submission is locked.
  if (!props.context.updateCurrent((files) => [...files, ...completedUploads.values()])) return;
  pendingItems.value = pendingItems.value.filter((entry) => {
    if (!completedUploads.has(entry.localId)) return true;
    if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
    return false;
  });
  completedUploads.clear();
}

async function runUpload(entry: PendingUploadEntry) {
  const draftRevision = props.context.draftRevision();
  try {
    const uploaded = await props.upload(entry.file, {
      signal: entry.controller.signal,
      onProgress: (percent) => {
        if (entry.controller.signal.aborted) return;
        const clamped = Number.isFinite(percent)
          ? Math.max(0, Math.min(100, Math.round(percent)))
          : 0;
        updatePending(entry.localId, (item) => ({ ...item, percent: clamped }));
      },
    });
    if (entry.controller.signal.aborted || draftRevision !== props.context.draftRevision()) return;
    const stillPresent = pendingItems.value.some((item) => item.localId === entry.localId);
    if (!stillPresent) return;
    completedUploads.set(entry.localId, uploaded);
    commitCompletedUploads();
  } catch (error) {
    if (entry.controller.signal.aborted || draftRevision !== props.context.draftRevision()) return;
    const errorMessage = error instanceof Error ? error.message : t('form.upload.failed');
    updatePending(entry.localId, (item) => ({
      ...item,
      status: 'error',
      errorMessage,
    }));
  }
}

function handleFilesSelected(files: File[]) {
  if (isDisabled.value) return;
  localValidationError.value = '';
  const remainingSlots =
    props.maxCount !== undefined
      ? Math.max(0, props.maxCount - props.context.value.length - pendingItems.value.length)
      : files.length;

  if (props.maxCount !== undefined && files.length > remainingSlots) {
    localValidationError.value = t('form.upload.countExceeded', { max: props.maxCount });
    if (remainingSlots === 0) return;
  }

  const acceptedFiles = files.slice(0, props.multiple ? remainingSlots : 1);
  for (const file of acceptedFiles) {
    if (!matchesAccept(file, props.accept)) {
      localValidationError.value = t('form.upload.typeRejected', { name: file.name });
      continue;
    }
    if (props.maxSize !== undefined && file.size > props.maxSize) {
      localValidationError.value = t('form.upload.sizeExceeded', {
        name: file.name,
        max: formatBytes(props.maxSize),
      });
      continue;
    }
    const previewUrl =
      props.listType === 'picture' &&
      file.type.startsWith('image/') &&
      typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : undefined;
    const entry: PendingUploadEntry = {
      localId: `upload-${++localSeq}`,
      file,
      name: file.name,
      size: file.size,
      previewUrl,
      status: 'uploading',
      percent: 0,
      controller: new AbortController(),
    };
    pendingItems.value = [...pendingItems.value, entry];
    void runUpload(entry);
  }
}

function retryUpload(localId: string) {
  if (isDisabled.value) return;
  const target = pendingItems.value.find((item) => item.localId === localId);
  if (target?.status !== 'error') return;
  const retried: PendingUploadEntry = {
    ...target,
    status: 'uploading',
    percent: 0,
    errorMessage: undefined,
    controller: new AbortController(),
  };
  updatePending(localId, () => retried);
  void runUpload(retried);
}

function removeUploaded(id: string) {
  if (isDisabled.value) return;
  props.context.updateCurrent((files) => files.filter((file) => file.id !== id));
}

onMounted(() =>
  props.context.registerFocus(() => {
    triggerRef.value?.focus();
  }),
);
onBeforeUnmount(() => {
  props.context.registerFocus(undefined);
  clearPendingUploads();
});
</script>

<template>
  <div data-slot="field-upload-wrap" class="flex min-w-0 flex-col gap-2.5">
    <FileUploadTrigger
      ref="triggerRef"
      :id="context.inputId"
      :accept="accept"
      :compact="compact"
      :multiple="multiple"
      :disabled="isDisabled || reachedMaxCount"
      :label="resolvedLabel"
      :hint="resolvedHint"
      :aria-invalid="Boolean(context.errors.length || localValidationError)"
      :aria-describedby="describedBy"
      @files-selected="handleFilesSelected"
    />

    <p v-if="localValidationError" role="alert" class="text-xs text-destructive">
      {{ localValidationError }}
    </p>

    <ul
      v-if="context.value.length || pendingItems.length"
      data-slot="upload-file-list"
      class="flex flex-col gap-1.5"
    >
      <li
        v-for="item in context.value"
        :key="item.id"
        data-slot="upload-file-item"
        class="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-2.5 py-2 text-xs"
      >
        <ImageThumbnail
          v-if="listType === 'picture' && item.url"
          :size="36"
          :src="item.url"
          :alt="item.name"
        />
        <ImageIcon
          v-else-if="listType === 'picture'"
          class="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <FileText v-else class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium text-foreground">{{ item.name }}</p>
          <p v-if="item.size !== undefined" class="text-[11px] text-muted-foreground">
            {{ formatBytes(item.size) }}
          </p>
        </div>
        <Button
          v-if="!isDisabled"
          type="button"
          variant="ghost"
          size="icon"
          class="size-6 shrink-0 text-muted-foreground hover:text-destructive"
          :aria-label="t('form.upload.remove')"
          @click="removeUploaded(item.id)"
        >
          <Trash2 class="size-3.5" aria-hidden="true" />
        </Button>
      </li>

      <li
        v-for="entry in pendingItems"
        :key="entry.localId"
        data-slot="upload-pending-item"
        class="flex items-center gap-2.5 rounded-lg border border-border/70 bg-secondary/40 px-2.5 py-2 text-xs"
      >
        <img
          v-if="listType === 'picture' && entry.previewUrl"
          :src="entry.previewUrl"
          :alt="entry.name"
          class="size-9 shrink-0 rounded object-cover opacity-80"
        />
        <FileText v-else class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium text-foreground">{{ entry.name }}</p>
          <p v-if="entry.status === 'uploading'" class="text-[11px] text-muted-foreground">
            {{ t('form.upload.uploading', { percent: entry.percent }) }}
          </p>
          <p v-else role="alert" class="text-[11px] text-destructive">
            {{ entry.errorMessage ?? t('form.upload.failed') }}
          </p>
          <Progress
            v-if="entry.status === 'uploading'"
            :aria-label="entry.name"
            :model-value="entry.percent"
            class="mt-1"
          />
        </div>
        <Button
          v-if="entry.status === 'error'"
          :disabled="isDisabled"
          type="button"
          variant="ghost"
          size="icon"
          class="size-6 shrink-0 text-muted-foreground hover:text-foreground"
          :aria-label="t('form.upload.retry')"
          @click="retryUpload(entry.localId)"
        >
          <RotateCw class="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          :disabled="isDisabled"
          type="button"
          variant="ghost"
          size="icon"
          class="size-6 shrink-0 text-muted-foreground hover:text-destructive"
          :aria-label="t('form.upload.cancel')"
          @click="removePending(entry.localId)"
        >
          <X class="size-3.5" aria-hidden="true" />
        </Button>
      </li>
    </ul>
  </div>
</template>
