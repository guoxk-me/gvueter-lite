<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import { Monitor, Moon, Sun } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDisplayPreferences, type ColorMode } from '@/composables/use-display-preferences';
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

// AI modified: cycle the saved preference even when system and explicit modes look identical.
const modeCycle = {
  system: { icon: Monitor, next: 'light', label: 'preferences.colorMode.switchToLight' },
  light: { icon: Sun, next: 'dark', label: 'preferences.colorMode.switchToDark' },
  dark: { icon: Moon, next: 'system', label: 'preferences.colorMode.switchToSystem' },
} as const satisfies Record<ColorMode, { icon: typeof Sun; next: ColorMode; label: string }>;
const currentMode = computed(() => modeCycle[preferences.colorMode.value]);
const actionLabel = computed(() => t(currentMode.value.label));

function toggleColorMode(event: MouseEvent) {
  const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  const rect = trigger?.getBoundingClientRect();
  const origin =
    rect && (rect.width > 0 || rect.height > 0)
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : event.clientX || event.clientY
        ? { x: event.clientX, y: event.clientY }
        : undefined;
  preferences.setColorMode(currentMode.value.next, { kind: 'radial', origin });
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
        :data-color-mode="preferences.colorMode.value"
        class="size-10 rounded-lg text-muted-foreground md:size-9"
        @click="toggleColorMode"
      >
        <component :is="currentMode.icon" aria-hidden="true" />
      </Button>
    </TooltipTrigger>
    <!-- AI modified: keep the announced tooltip in sync if the action changes while it is open. -->
    <TooltipContent :aria-label="actionLabel" side="bottom" :side-offset="8" class="shell-popover">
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
    :data-color-mode="preferences.colorMode.value"
    :title="actionLabel"
    class="size-10 rounded-lg text-muted-foreground md:size-9"
    @click="toggleColorMode"
  >
    <component :is="currentMode.icon" aria-hidden="true" />
  </Button>
</template>
