<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useElementSize } from '@vueuse/core';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

defineProps<{ source: string; description: string }>();
const emit = defineEmits<{ error: [] }>();
const { t } = useAppI18n();
const viewport = useTemplateRef<HTMLElement>('viewport');
const { width, height } = useElementSize(viewport);
const original = shallowRef({ width: 0, height: 0 });
const zoom = shallowRef(1);
const angle = shallowRef(0);
const imageSize = computed(() => {
  // AI modified: the scrollable footprint follows the rotated bounds so all four corners remain reachable.
  const sideways = angle.value % 180 !== 0;
  const w = original.value.width;
  const h = original.value.height;
  const fit = Math.min(1, width.value / (sideways ? h : w), height.value / (sideways ? w : h));
  const scale = Number.isFinite(fit) ? zoom.value * fit : 0;
  return {
    width: w * scale,
    height: h * scale,
    outerWidth: (sideways ? h : w) * scale,
    outerHeight: (sideways ? w : h) * scale,
  };
});
function load(event: Event) {
  if (event.target instanceof HTMLImageElement)
    original.value = { width: event.target.naturalWidth, height: event.target.naturalHeight };
}
function reset() {
  zoom.value = 1;
  angle.value = 0;
}
</script>
<template>
  <div class="min-w-0 space-y-2">
    <div class="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        :disabled="zoom <= 0.25"
        @click="zoom = Math.max(0.25, zoom / 2)"
        >{{ t('pages.system.files.zoomOut') }}</Button
      >
      <span class="text-sm tabular-nums" aria-live="polite">{{ zoom * 100 }}%</span>
      <Button
        variant="outline"
        size="sm"
        :disabled="zoom >= 4"
        @click="zoom = Math.min(4, zoom * 2)"
        >{{ t('pages.system.files.zoomIn') }}</Button
      >
      <Button variant="outline" size="sm" @click="angle = (angle + 90) % 360">{{
        t('pages.system.files.rotate')
      }}</Button>
      <Button variant="ghost" size="sm" :disabled="angle === 0 && zoom === 1" @click="reset">{{
        t('pages.system.files.resetImage')
      }}</Button>
    </div>
    <div
      ref="viewport"
      tabindex="0"
      :aria-label="description"
      role="region"
      class="flex h-[min(48dvh,30rem)] overflow-auto rounded-md bg-muted/40"
    >
      <div
        class="relative m-auto shrink-0 overflow-hidden"
        :style="{ width: imageSize.outerWidth + 'px', height: imageSize.outerHeight + 'px' }"
      >
        <img
          :src="source"
          :alt="description"
          class="absolute top-1/2 left-1/2 max-w-none"
          :style="{
            width: imageSize.width + 'px',
            height: imageSize.height + 'px',
            transform: 'translate(-50%, -50%) rotate(' + angle + 'deg)',
          }"
          @load="load"
          @error="emit('error')"
        />
      </div>
    </div>
  </div>
</template>
