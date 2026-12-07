<script setup lang="ts">
import { cn } from 'cn';
import type { FormColumns } from './types';

// AI modified: sections own the layout so all three layouts share one field renderer.
defineProps<{ groupId: string; title?: string; description?: string; columns: FormColumns }>();
function gridClassForColumns(cols: FormColumns): string | undefined {
  if (cols === 2) return 'grid grid-cols-1 md:grid-cols-2 gap-4';
  if (cols === 3) return 'grid grid-cols-1 md:grid-cols-3 gap-4';
  return undefined;
}
</script>
<template>
  <fieldset
    v-if="title"
    data-slot="form-group"
    :data-group-id="groupId"
    class="flex min-w-0 flex-col gap-3 border-0 p-0 m-0"
  >
    <div class="flex flex-col gap-0.5">
      <legend class="text-sm font-semibold text-foreground">{{ title }}</legend>
      <p v-if="description" class="text-xs text-muted-foreground">
        {{ description }}
      </p>
    </div>
    <div
      data-slot="form-grid"
      :data-columns="columns"
      :class="cn('flex flex-col gap-4', gridClassForColumns(columns))"
    >
      <slot />
    </div>
  </fieldset>
  <div
    v-else-if="columns > 1"
    data-slot="form-grid"
    :data-columns="columns"
    :class="gridClassForColumns(columns)"
  >
    <slot />
  </div>
  <slot v-else />
</template>
