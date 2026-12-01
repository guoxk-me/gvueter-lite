<script setup lang="ts">
defineProps<{ title: string }>();
</script>
<template>
  <figure class="chart-surface min-w-0 rounded-xl border bg-card p-4">
    <figcaption class="mb-3 font-semibold">{{ title }}</figcaption>
    <slot />
  </figure>
</template>
<style scoped>
.chart-surface {
  --vis-axis-tick-label-color: var(--muted-foreground);
  --vis-axis-grid-color: var(--border);
  --vis-tooltip-background-color: var(--popover);
  --vis-tooltip-text-color: var(--popover-foreground);
}
</style>
