<script setup lang="ts">
import { shallowRef, useTemplateRef, type HTMLAttributes } from 'vue';
import { UploadCloud } from '@lucide/vue';
import { cn } from 'cn';

const props = withDefaults(
  defineProps<{
    id?: string;
    accept?: string;
    multiple?: boolean;
    disabled?: boolean;
    label?: string;
    hint?: string;
    ariaInvalid?: boolean;
    ariaDescribedby?: string;
    class?: HTMLAttributes['class'];
  }>(),
  {
    multiple: true,
    disabled: false,
  },
);

const emit = defineEmits<{
  filesSelected: [files: File[]];
}>();

const fileInput = useTemplateRef<HTMLInputElement>('fileInput');
const dropZone = useTemplateRef<HTMLButtonElement>('dropZone');
const isDragging = shallowRef(false);

function openPicker() {
  if (props.disabled) return;
  fileInput.value?.click();
}

function handleChange(event: Event) {
  const input = event.target as HTMLInputElement | null;
  if (!input?.files?.length) return;
  emit('filesSelected', Array.from(input.files));
  input.value = '';
}

function handleDragOver(event: DragEvent) {
  if (props.disabled) return;
  event.preventDefault();
  isDragging.value = true;
}

function handleDragLeave() {
  isDragging.value = false;
}

function handleDrop(event: DragEvent) {
  isDragging.value = false;
  if (props.disabled) return;
  event.preventDefault();
  const files = event.dataTransfer?.files;
  if (files?.length) emit('filesSelected', Array.from(files));
}

function focus() {
  dropZone.value?.scrollIntoView?.({ block: 'nearest' });
  dropZone.value?.focus();
}

defineExpose({ focus, openPicker });
</script>

<template>
  <div data-slot="file-upload-trigger" class="min-w-0">
    <input
      ref="fileInput"
      type="file"
      class="sr-only"
      tabindex="-1"
      :accept="accept"
      :multiple="multiple"
      :disabled="disabled"
      @change="handleChange"
    />
    <button
      :id="id"
      ref="dropZone"
      type="button"
      data-slot="file-upload-dropzone"
      :disabled="disabled"
      :aria-invalid="ariaInvalid"
      :aria-describedby="ariaDescribedby"
      :class="
        cn(
          'flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-secondary/40 px-4 py-5 text-center transition-colors outline-none hover:bg-secondary/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-50',
          isDragging && 'border-primary bg-primary/5',
          props.class,
        )
      "
      @click="openPicker"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <UploadCloud class="size-5 text-muted-foreground" aria-hidden="true" />
      <span class="text-sm font-medium text-foreground">{{ label }}</span>
      <span v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</span>
    </button>
  </div>
</template>
