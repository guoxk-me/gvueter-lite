<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import { Moon, Sun } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDisplayPreferences } from '@/composables/use-display-preferences';
import { useAppI18n } from '@/locales';

withDefaults(
  defineProps<{
    withTooltip?: boolean;
  }>(),
  {
    withTooltip: false,
  },
);

const { t } = useAppI18n();
const preferences = useDisplayPreferences();

const isDark = computed(() => preferences.resolvedColorMode.value === 'dark');
const actionLabel = computed(() =>
  isDark.value ? t('preferences.colorMode.switchToLight') : t('preferences.colorMode.switchToDark'),
);

// AI modified: direct toggle flips to the opposite rendered scheme and expands a radial View Transition from the icon center.
function toggleColorMode(event: MouseEvent) {
  const target = isDark.value ? 'light' : 'dark';
  const nextMode = target === preferences.systemColorMode.value ? 'system' : target;
  const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  const rect = trigger?.getBoundingClientRect();
  const origin =
    rect && (rect.width > 0 || rect.height > 0)
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : event.clientX || event.clientY
        ? { x: event.clientX, y: event.clientY }
        : undefined;
  preferences.setColorMode(nextMode, { kind: 'radial', origin });
}
</script>

<template>
  <Tooltip v-if="withTooltip">
    <TooltipTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        type="button"
        data-shell-trigger="color-mode"
        :aria-label="actionLabel"
        :aria-pressed="isDark"
        class="size-10 rounded-lg text-muted-foreground md:size-9"
        @click="toggleColorMode"
      >
        <component :is="isDark ? Moon : Sun" aria-hidden="true" />
      </Button>
    </TooltipTrigger>
    <TooltipContent side="bottom" :side-offset="8" class="shell-popover">
      {{ actionLabel }}
    </TooltipContent>
  </Tooltip>
  <Button
    v-else
    variant="ghost"
    size="icon"
    type="button"
    data-shell-trigger="color-mode"
    :aria-label="actionLabel"
    :aria-pressed="isDark"
    :title="actionLabel"
    class="size-10 rounded-lg text-muted-foreground md:size-9"
    @click="toggleColorMode"
  >
    <component :is="isDark ? Moon : Sun" aria-hidden="true" />
  </Button>
</template>
