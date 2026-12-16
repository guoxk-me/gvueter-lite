<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch, watchEffect } from 'vue';
import { useElementVisibility } from '@vueuse/core';
import { ImageOff, Image as ImageIcon } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useTabActive } from '@/composables/use-tab-lifecycle';
import { useAppI18n } from '@/locales';

const props = defineProps<{
  src?: string | null;
  alt: string;
  load?: (src: string, signal: AbortSignal) => Promise<Blob>;
  size?: number;
}>();
const { t } = useAppI18n();
const active = useTabActive();
const host = useTemplateRef<HTMLElement>('host');
const visible = useElementVisibility(host);
const open = shallowRef(false);
const failed = shallowRef(false);
const url = shallowRef('');
const edge = computed(() => (props.size ?? 40) + 'px');
watch([active, () => props.src], () => {
  open.value = false;
});

// AI modified: cancel offscreen private reads and revoke only URLs owned by this thumbnail.
watchEffect(async (cleanup) => {
  const { src, load } = props;
  url.value = '';
  failed.value = false;
  if (!src || !active.value) return;
  if (!load) {
    url.value = src;
    return;
  }
  if (!visible.value && !open.value) return;
  const controller = new AbortController();
  let objectUrl: string | undefined;
  cleanup(() => {
    controller.abort();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  });
  try {
    const blob = await load(src, controller.signal);
    if (controller.signal.aborted) return;
    if (!blob.type.startsWith('image/')) throw new Error('Unexpected media type');
    objectUrl = URL.createObjectURL(blob);
    url.value = objectUrl;
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  }
});
</script>
<template>
  <Dialog v-model:open="open">
    <span
      ref="host"
      data-slot="image-thumbnail"
      class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted align-middle text-muted-foreground"
      :style="{ width: edge, height: edge }"
    >
      <DialogTrigger v-if="url && !failed" as-child>
        <Button
          type="button"
          variant="ghost"
          class="size-full rounded-md p-0 focus-visible:ring-inset"
          :aria-label="t('table.image.open', { name: alt })"
          @click.stop
        >
          <img
            :key="url"
            :src="url"
            :alt="alt"
            loading="lazy"
            decoding="async"
            class="size-full object-cover"
            @error="
              failed = true;
              open = false;
            "
          />
        </Button>
      </DialogTrigger>
      <ImageOff
        v-else-if="failed"
        class="size-4"
        role="img"
        :aria-label="t('table.image.failed')"
      />
      <ImageIcon
        v-else
        class="size-4"
        role="img"
        :aria-label="src ? t('table.image.loading') : t('table.image.empty')"
      />
    </span>
    <DialogContent class="sm:max-w-3xl">
      <DialogTitle class="break-words">{{ alt }}</DialogTitle>
      <DialogDescription class="sr-only">{{
        t('table.image.open', { name: alt })
      }}</DialogDescription>
      <img
        v-if="url"
        :src="url"
        :alt="alt"
        class="mx-auto max-h-[75dvh] max-w-full object-contain"
      />
    </DialogContent>
  </Dialog>
</template>
