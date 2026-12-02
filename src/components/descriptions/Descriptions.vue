<script setup lang="ts">
withDefaults(defineProps<{ columns?: 1 | 2 | 3; bordered?: boolean }>(), { columns: 2 });
</script>
<template>
  <!-- AI modified: keep definition pairs readable in narrow drawers and wide detail pages. -->
  <dl
    :style="{ '--description-double-span': columns === 1 ? 1 : 2 }"
    class="grid grid-cols-1 gap-x-6 gap-y-4"
    :class="[
      columns >= 2 && 'sm:grid-cols-2',
      columns === 3 && 'lg:grid-cols-3',
      bordered && 'rounded-xl border bg-card p-5',
    ]"
  >
    <slot />
  </dl>
</template>
