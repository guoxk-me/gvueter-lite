<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef, watch } from 'vue';

import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

// AI modified: use one soft selection surface instead of stacking a border and an accent stripe.
import { RouterLink, useRoute } from 'vue-router';
import type { ShellPage } from '../router/page-meta';
import { useAppI18n } from '../locales';
import ShellIcon from './ShellIcon.vue';
const props = defineProps<{
  page: ShellPage;
  collapsed?: boolean;
  nested?: boolean;
  flyout?: boolean;
}>();
const { t } = useAppI18n();
const route = useRoute();
// AI modified: detail routes keep their owning list selected in every sidebar presentation.
const currentLocation = computed(() => {
  if (route.name === props.page.name) return 'page';
  if (route.meta.parentPage === props.page.name) return 'location';
});
const title = computed(() => t(props.page.meta.titleKey));
// AI modified: icon-only links expose the same labels to keyboard and pointer users without native duplicate hints.
const isTooltipOpen = shallowRef(false);
watch(
  () => props.collapsed,
  () => {
    isTooltipOpen.value = false;
  },
);
</script>
<template>
  <!-- AI modified: shared shadcn-vue controls preserve the shell interaction contract. -->
  <Tooltip v-model:open="isTooltipOpen" :disabled="!collapsed">
    <TooltipTrigger as-child>
      <RouterLink
        :to="{ name: page.name }"
        :aria-label="title"
        :aria-current="currentLocation"
        class="relative flex overflow-hidden whitespace-nowrap items-center gap-3 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
        :class="[
          nested ? 'my-0.5 min-h-9 px-3 py-2 text-[13px]' : 'shell-menu-row text-sm font-medium',
          'border-transparent',
          currentLocation
            ? 'bg-accent font-medium text-accent-foreground hover:bg-accent'
            : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground',
        ]"
      >
        <ShellIcon
          v-if="!nested || flyout"
          :name="page.meta.icon"
          :class="currentLocation ? 'text-primary' : 'text-muted-foreground'"
        />
        <!-- AI modified: retain labels during reversal instead of remounting at an intermediate width. -->
        <span :class="!nested && 'shell-menu-label'" :aria-hidden="collapsed || undefined">{{
          title
        }}</span>
      </RouterLink>
    </TooltipTrigger>

    <TooltipContent
      v-if="collapsed"
      side="right"
      :side-offset="12"
      class="shell-theme shell-popover"
    >
      {{ title }}
    </TooltipContent>
  </Tooltip>
</template>
