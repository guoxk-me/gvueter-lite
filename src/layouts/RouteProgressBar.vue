<script setup lang="ts">
import { inject, shallowRef } from 'vue';
import { routeProgressKey } from '@/router/navigation-progress';
import { useAppI18n } from '@/locales';

const progress = inject(routeProgressKey, shallowRef('idle'));
const { t } = useAppI18n();
</script>
<template>
  <!-- AI modified: keep navigation feedback out of the grid so the workspace never shifts. -->
  <div
    v-if="progress !== 'idle'"
    role="progressbar"
    :aria-label="t('workspaceTools.loading')"
    class="pointer-events-none fixed inset-x-0 top-0 z-40 h-0.5 overflow-hidden"
  >
    <div class="route-progress h-full origin-left bg-primary" :data-state="progress" />
  </div>
</template>
<style scoped>
.route-progress {
  transform: scaleX(0.92);
  transition: transform 5s cubic-bezier(0.1, 0.7, 0.2, 1);
  @starting-style {
    transform: scaleX(0.08);
  }
}
.route-progress[data-state='complete'] {
  transform: scaleX(1);
  opacity: 0;
  transition:
    transform 80ms ease-out,
    opacity 50ms 70ms;
}
@media (prefers-reduced-motion: reduce) {
  .route-progress,
  .route-progress[data-state='complete'] {
    transition: none;
  }
}
</style>
