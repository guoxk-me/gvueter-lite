<script setup lang="ts">
import { FileText } from '@lucide/vue';
// AI modified: keep placeholders on the canvas so an empty card does not dominate the lightweight shell.
</script>
<template>
  <section
    aria-label="页面内容占位"
    class="flex flex-1 flex-col items-center justify-center gap-3 pb-16"
  >
    <FileText :size="28" :stroke-width="1.25" class="text-stone-400" aria-hidden="true" />
    <p class="text-[13px] text-stone-500">此页面暂未开放。</p>
  </section>
</template>
