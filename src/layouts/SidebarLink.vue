<script setup lang="ts">
// AI modified: use one soft selection surface instead of stacking a border and an accent stripe.
import { RouterLink, useRoute } from 'vue-router';
import type { ShellPage } from '../router/routes';
import ShellIcon from './ShellIcon.vue';
const props = defineProps<{ page: ShellPage; collapsed?: boolean; nested?: boolean }>();
const route = useRoute();
const isActive = computed(() => route.name === props.page.name);
</script>
<template>
  <RouterLink
    :to="{ name: page.name }"
    :aria-label="page.meta.title"
    :title="collapsed ? page.meta.title : undefined"
    :aria-current="isActive ? 'page' : undefined"
    class="relative flex overflow-hidden whitespace-nowrap items-center gap-3 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
    :class="[
      nested ? 'my-0.5 min-h-9 px-3 py-2 text-[13px]' : 'shell-menu-row text-sm font-medium',
      !nested &&
        (collapsed && isActive
          ? 'border-violet-200/70'
          : collapsed
            ? 'border-transparent hover:border-border'
            : 'border-transparent'),
      isActive
        ? 'bg-accent font-medium text-accent-foreground hover:bg-accent'
        : 'text-muted-foreground hover:bg-stone-200/50 hover:text-foreground',
    ]"
  >
    <ShellIcon
      v-if="!nested"
      :name="page.meta.icon"
      :class="isActive ? 'text-primary' : 'text-stone-500'"
    />
    <!-- AI modified: retain labels during reversal instead of remounting at an intermediate width. -->
    <span :class="!nested && 'shell-menu-label'" :aria-hidden="collapsed || undefined">{{
      page.meta.title
    }}</span>
  </RouterLink>
</template>
