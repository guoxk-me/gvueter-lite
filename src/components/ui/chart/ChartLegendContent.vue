<script setup lang="ts">
defineProps<{ entries: readonly { label: string; color: string; count?: number }[] }>();
</script>
<template>
  <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    <li v-for="entry in entries" :key="entry.label">
      <i class="mr-1 inline-block size-2 rounded-full" :style="{ background: entry.color }" />{{
        entry.label
      }}<span v-if="entry.count !== undefined"> · {{ entry.count }}</span>
    </li>
  </ul>
</template>
