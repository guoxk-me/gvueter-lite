<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, type HTMLAttributes } from 'vue';
import { LoaderCircle, UploadCloud } from '@lucide/vue';
import { cn } from 'cn';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';

const props = withDefaults(
  defineProps<{
    id?: string;
    accept?: string;
    multiple?: boolean;
    disabled?: boolean;
    compact?: boolean;
    loading?: boolean;
    progress?: number;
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

// AI modified: keep picker and drag guards in sync during an upload.
const isBlocked = computed(() => props.disabled || props.loading);
const progressPercent = computed(() =>
  typeof props.progress === 'number' && Number.isFinite(props.progress)
    ? Math.min(100, Math.max(0, Math.round(props.progress)))
    : undefined,
);

function openPicker() {
  if (isBlocked.value) return;
  fileInput.value?.click();
}

function handleChange(event: Event) {
  const input = event.target as HTMLInputElement | null;
  if (isBlocked.value || !input?.files?.length) return;
  emit('filesSelected', Array.from(input.files));
  input.value = '';
}

function handleDragOver(event: DragEvent) {
  event.preventDefault();
  if (isBlocked.value) return;
  isDragging.value = true;
}

function handleDragLeave() {
  isDragging.value = false;
}

function handleDrop(event: DragEvent) {
  isDragging.value = false;
  event.preventDefault();
  if (isBlocked.value) return;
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
  <div
    data-slot="file-upload-trigger"
    class="relative min-w-0"
    :class="compact && 'w-fit max-w-full'"
  >
    <input
      ref="fileInput"
      type="file"
      class="sr-only"
      tabindex="-1"
      :accept="accept"
      :multiple="multiple"
      :disabled="isBlocked"
      @change="handleChange"
    />
    <!-- AI modified: use the shared button for the visible file picker and drop zone. -->
    <Button
      :id="id"
      ref="dropZone"
      type="button"
      variant="outline"
      :data-slot="compact ? 'file-upload-compact' : 'file-upload-dropzone'"
      :aria-busy="loading"
      :disabled="isBlocked"
      :aria-invalid="ariaInvalid"
      :aria-describedby="ariaDescribedby"
      :class="
        cn(
          'relative overflow-hidden',
          compact
            ? 'h-8 max-w-full gap-1.5 px-2.5'
            : 'h-auto w-full flex-col gap-1.5 rounded-lg border-dashed px-4 py-5 text-center whitespace-normal',
          isDragging && 'border-primary bg-primary/5',
          props.class,
        )
      "
      @click="openPicker"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <component
        :is="loading ? LoaderCircle : UploadCloud"
        :class="loading && 'animate-spin'"
        data-icon="inline-start"
        class="text-muted-foreground"
        aria-hidden="true"
      />
      <span class="text-sm font-medium text-foreground" :class="compact && 'truncate'">{{
        label
      }}</span>
      <span v-if="hint && !compact" class="text-xs text-muted-foreground">{{ hint }}</span>
    </Button>
    <!-- AI modified: a button's descendants cannot expose an independent progress role. -->
    <Progress
      v-if="loading && progressPercent !== undefined"
      :aria-label="label"
      :model-value="progressPercent"
      class="pointer-events-none absolute bottom-0 left-0 h-0.5"
    />
  </div>
</template>
