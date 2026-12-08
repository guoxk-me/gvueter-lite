<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef, watch } from 'vue';

import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

// AI modified: use one soft selection surface instead of stacking a border and an accent stripe.
import { RouterLink, useRoute } from 'vue-router';
import { trustedMenuUrl, type MenuDestination, type MenuBadge } from '../router/page-meta';
import { useAppI18n } from '../locales';
import ShellIcon from './ShellIcon.vue';
const props = defineProps<{
  page: MenuDestination;
  badges: Readonly<Record<MenuBadge, number>>;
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
const badge = computed(() => (props.page.meta.badge ? props.badges[props.page.meta.badge] : 0));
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
      <component
        :is="page.external ? 'a' : RouterLink"
        v-bind="
          page.external
            ? { href: trustedMenuUrl(page.path), target: '_blank', rel: 'noopener noreferrer' }
            : { to: { name: page.name } }
        "
        :aria-label="title"
        :aria-description="badge > 0 ? String(badge) : undefined"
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
        <Badge
          v-if="badge > 0"
          variant="secondary"
          :class="
            collapsed
              ? 'absolute right-0.5 top-0 min-w-3 rounded-full px-1 text-[9px]'
              : 'ml-auto px-1.5 text-[10px]'
          "
          >{{ badge > 99 ? '99+' : badge }}</Badge
        >
      </component>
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
