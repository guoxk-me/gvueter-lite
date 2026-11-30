<script setup lang="ts">
import { shallowRef, useTemplateRef, type HTMLAttributes } from 'vue';
import { UploadCloud } from '@lucide/vue';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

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
const dropZone = useTemplateRef<InstanceType<typeof Button>>('dropZone');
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
  const button = dropZone.value?.$el;
  if (!(button instanceof HTMLElement)) return;
  button.scrollIntoView?.({ block: 'nearest' });
  button.focus();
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
    <!-- AI modified: use the shared button for the visible file picker and drop zone. -->
    <Button
      :id="id"
      ref="dropZone"
      type="button"
      variant="outline"
      data-slot="file-upload-dropzone"
      :disabled="disabled"
      :aria-invalid="ariaInvalid"
      :aria-describedby="ariaDescribedby"
      :class="
        cn(
          'h-auto w-full flex-col gap-1.5 rounded-lg border-dashed px-4 py-5 text-center whitespace-normal',
          isDragging && 'border-primary bg-primary/5',
          props.class,
        )
      "
      @click="openPicker"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <UploadCloud data-icon="inline-start" class="text-muted-foreground" aria-hidden="true" />
      <span class="text-sm font-medium text-foreground">{{ label }}</span>
      <span v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</span>
    </Button>
  </div>
</template>
