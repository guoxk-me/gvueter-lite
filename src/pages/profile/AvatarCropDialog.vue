<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch, watchEffect } from 'vue';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { useAppI18n } from '@/locales';

const props = defineProps<{
  open: boolean;
  file?: File;
  upload: (avatar: File) => Promise<void>;
}>();
const emit = defineEmits<{ close: []; closed: [] }>();
const { t } = useAppI18n();
const photo = shallowRef<HTMLImageElement>();
const canvas = useTemplateRef<HTMLCanvasElement>('preview');
const zoom = shallowRef(1);
const horizontal = shallowRef(50);
const vertical = shallowRef(50);
const failure = shallowRef('');
const isSaving = shallowRef(false);
const cropSize = computed(() =>
  photo.value ? Math.min(photo.value.naturalWidth, photo.value.naturalHeight) / zoom.value : 0,
);
watch(
  () => props.file,
  (file, _previous, cleanup) => {
    photo.value = undefined;
    failure.value = '';
    zoom.value = 1;
    horizontal.value = vertical.value = 50;
    if (!file) return;
    const source = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      photo.value = image;
    };
    image.onerror = () => {
      failure.value = t('pages.profile.cropFailed');
    };
    cleanup(() => {
      image.onload = image.onerror = null;
      URL.revokeObjectURL(source);
    });
    image.src = source;
  },
  { immediate: true },
);
// AI modified: resize the same square canvas shown to the user and uploaded after confirmation.
watchEffect(
  () => {
    const image = photo.value;
    const preview = canvas.value;
    if (!image || !preview || !cropSize.value) return;
    const side = cropSize.value;
    const size = Math.max(1, Math.min(512, Math.round(side)));
    preview.width = preview.height = size;
    preview
      .getContext('2d')
      ?.drawImage(
        image,
        ((image.naturalWidth - side) * horizontal.value) / 100,
        ((image.naturalHeight - side) * vertical.value) / 100,
        side,
        side,
        0,
        0,
        size,
        size,
      );
  },
  { flush: 'post' },
);
async function save() {
  if (!canvas.value || !photo.value || !props.file || isSaving.value) return;
  const source = props.file;
  isSaving.value = true;
  failure.value = '';
  try {
    const preview = canvas.value;
    // AI modified: retain supported source formats so file-storage MIME policies still apply after cropping.
    const mimeType = ['image/jpeg', 'image/webp'].includes(source.type) ? source.type : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => preview.toBlob(resolve, mimeType));
    if (!blob) throw Error(t('pages.profile.cropFailed'));
    if (!props.open || props.file !== source) return;
    const extension =
      blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
    await props.upload(
      new File([blob], source.name.replace(/\.[^.]+$/, '') + '.' + extension, { type: blob.type }),
    );
    if (props.file === source) emit('close');
  } catch (error) {
    if (props.file === source)
      failure.value =
        error instanceof Error ? error.message : t('pages.profile.avatarUploadFailed');
  } finally {
    isSaving.value = false;
  }
}
</script>
<template>
  <Dialog
    :open="open"
    @update:open="
      (next) => {
        if (!next && !isSaving) emit('close');
      }
    "
  >
    <DialogContent
      class="max-h-[90dvh] overflow-auto sm:max-w-md"
      :show-close-button="!isSaving"
      @close-auto-focus="emit('closed')"
    >
      <DialogHeader
        ><DialogTitle>{{ t('pages.profile.cropAvatar') }}</DialogTitle
        ><DialogDescription>{{ t('pages.profile.cropHint') }}</DialogDescription></DialogHeader
      >
      <canvas
        v-if="photo"
        ref="preview"
        class="mx-auto aspect-square w-full max-w-56 rounded-md border"
        :aria-label="t('pages.profile.cropAvatar')"
      />
      <p v-if="failure" role="alert" class="text-sm text-destructive">{{ failure }}</p>
      <p v-else-if="!photo" role="status">{{ t('common.loading') }}</p>
      <template v-if="photo">
        <div class="space-y-1">
          <Label as="span">{{ t('pages.profile.zoom') }} · {{ zoom }}×</Label>
          <Slider
            class="h-8"
            :thumb-label="t('pages.profile.zoom')"
            :min="1"
            :max="4"
            :step="0.05"
            :disabled="isSaving"
            :model-value="[zoom]"
            @update:model-value="zoom = $event?.[0] ?? zoom"
          />
        </div>
        <div class="space-y-1">
          <Label as="span">{{ t('pages.profile.horizontal') }} · {{ horizontal }}%</Label>
          <Slider
            class="h-8"
            :thumb-label="t('pages.profile.horizontal')"
            :min="0"
            :max="100"
            :step="1"
            :disabled="isSaving || cropSize >= photo.naturalWidth"
            :model-value="[horizontal]"
            @update:model-value="horizontal = $event?.[0] ?? horizontal"
          />
        </div>
        <div class="space-y-1">
          <Label as="span">{{ t('pages.profile.vertical') }} · {{ vertical }}%</Label>
          <Slider
            class="h-8"
            :thumb-label="t('pages.profile.vertical')"
            :min="0"
            :max="100"
            :step="1"
            :disabled="isSaving || cropSize >= photo.naturalHeight"
            :model-value="[vertical]"
            @update:model-value="vertical = $event?.[0] ?? vertical"
          />
        </div>
      </template>
      <DialogFooter
        ><Button variant="outline" :disabled="isSaving" @click="emit('close')">{{
          t('common.cancel')
        }}</Button>
        <Button :disabled="isSaving || !photo" @click="save">{{
          t(isSaving ? 'pages.profile.uploadingAvatar' : 'pages.profile.uploadCrop')
        }}</Button></DialogFooter
      >
    </DialogContent>
  </Dialog>
</template>
