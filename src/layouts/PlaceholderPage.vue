<script setup lang="ts">
import { FileText } from '@lucide/vue';
// AI modified: bias empty content toward the upper third while leaving room in short viewports.
</script>
<template>
  <section
    aria-label="页面内容占位"
    class="grid flex-1 grid-rows-[minmax(24px,1fr)_auto_minmax(48px,2fr)]"
  >
    <div class="row-start-2 flex flex-col items-center gap-3 px-4 text-center">
      <FileText :size="28" :stroke-width="1.25" class="text-stone-400" aria-hidden="true" />
      <p class="text-[13px] leading-5 text-muted-foreground">此页面暂未开放。</p>
    </div>
  </section>
</template>
