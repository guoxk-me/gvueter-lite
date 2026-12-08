<script setup lang="ts">
import { computed, shallowRef, watchEffect } from 'vue';
import { toast } from 'vue-sonner';
import { getFileContent, type StoredFile } from '@/api/files';
import { useAppI18n } from '@/locales';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import ImagePreview from './ImagePreview.vue';

const props = defineProps<{ open: boolean; file: StoredFile; sizeLabel: string }>();
const emit = defineEmits<{ closed: []; close: []; download: []; copyLink: [] }>();
const { t } = useAppI18n();
const kind = computed(() => {
  const { mimeType, sizeBytes } = props.file;
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType === 'application/pdf') return 'pdf';
  if (sizeBytes <= 1024 * 1024 && ['application/json', 'text/plain', 'text/csv'].includes(mimeType))
    return 'text';
  return 'metadata';
});
const preview = shallowRef<{ source?: string; text?: string }>();
const hasFailed = shallowRef(false);
const attempt = shallowRef(0);
watchEffect(async (onCleanup) => {
  void attempt.value;
  const file = props.file;
  const mode = kind.value;
  hasFailed.value = false;
  preview.value = undefined;
  if (mode === 'metadata') return;
  const controller = new AbortController();
  let objectUrl: string | undefined;
  // AI modified: release private file contents as soon as the account, dialog or file changes.
  onCleanup(() => {
    controller.abort();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  });
  try {
    const blob = await getFileContent(file.id, controller.signal);
    controller.signal.throwIfAborted();
    if (blob.type.split(';')[0] !== file.mimeType) throw new Error('Unexpected content type');
    if (mode === 'text') {
      if (blob.size > 1024 * 1024) throw new Error('Text preview limit exceeded');
      let text = await blob.text();
      if (file.mimeType === 'application/json') {
        try {
          text = JSON.stringify(JSON.parse(text), null, 2);
        } catch {
          /* Show malformed JSON as plain text. */
        }
      }
      if (!controller.signal.aborted) preview.value = { text };
    } else {
      // Blob URLs let the browser's PDF viewer render an authenticated response with frame protection.
      objectUrl = URL.createObjectURL(blob);
      preview.value = { source: objectUrl };
    }
  } catch {
    if (!controller.signal.aborted) hasFailed.value = true;
  }
});
async function copyContent() {
  if (preview.value?.text === undefined) return;
  try {
    await navigator.clipboard.writeText(preview.value.text);
    toast.success(t('pages.system.files.contentCopied'));
  } catch {
    toast.error(t('pages.system.files.contentCopyFailed'));
  }
}
</script>
<template>
  <Dialog :open="open" @update:open="(open) => !open && emit('close')">
    <DialogContent
      class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
      @close-auto-focus="emit('closed')"
    >
      <DialogHeader>
        <DialogTitle class="break-all">{{ file.originalName }}</DialogTitle>
        <DialogDescription>{{ file.mimeType }} · {{ sizeLabel }}</DialogDescription>
      </DialogHeader>
      <p v-if="kind === 'metadata'" class="rounded-md border p-4 text-sm text-muted-foreground">
        {{ t('pages.system.files.noPreview') }}
      </p>
      <div v-else-if="hasFailed" class="flex items-center justify-between gap-3">
        <p role="alert" class="text-sm text-destructive">
          {{ t('pages.system.files.previewFailed') }}
        </p>
        <Button size="sm" variant="outline" @click="attempt++">{{ t('common.retry') }}</Button>
      </div>
      <p v-else-if="!preview" role="status">{{ t('common.loading') }}</p>
      <ImagePreview
        v-else-if="kind === 'image' && preview.source"
        :key="preview.source"
        :source="preview.source"
        :description="file.originalName"
        @error="hasFailed = true"
      />
      <iframe
        v-else-if="kind === 'pdf'"
        :src="preview.source"
        :title="file.originalName"
        class="h-[65vh] w-full rounded-md border"
      />
      <pre
        v-else
        tabindex="0"
        class="max-h-[60vh] overflow-auto rounded-md bg-muted/40 p-3 text-sm"
        >{{ preview.text }}</pre>
      <DialogFooter class="flex-wrap gap-2">
        <Button v-if="kind === 'pdf' && preview?.source" as-child variant="outline"
          ><a :href="preview.source" target="_blank" rel="noopener noreferrer">{{
            t('pages.system.files.openPdf')
          }}</a></Button
        >
        <Button v-if="kind === 'text' && preview" variant="outline" @click="copyContent">{{
          t('pages.system.files.copyContent')
        }}</Button>
        <Button variant="outline" @click="emit('copyLink')">{{
          t('pages.system.files.actions.copyUrl')
        }}</Button>
        <Button variant="outline" @click="emit('download')">{{
          t('pages.system.files.actions.download')
        }}</Button>
        <Button @click="emit('close')">{{ t('common.close') }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
