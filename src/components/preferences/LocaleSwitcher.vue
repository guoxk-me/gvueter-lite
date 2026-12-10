<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import { Languages } from '@lucide/vue';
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

const isEnglish = computed(() => preferences.resolvedLocale.value === 'en-US');
const actionLabel = computed(() =>
  isEnglish.value ? t('preferences.locale.switchToZh') : t('preferences.locale.switchToEn'),
);

function toggleLocale() {
  preferences.setLocale(isEnglish.value ? 'zh-CN' : 'en-US');
}
</script>

<template>
  <Tooltip v-if="withTooltip">
    <TooltipTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        type="button"
        data-shell-trigger="locale"
        :aria-label="actionLabel"
        class="size-10 rounded-lg text-muted-foreground md:size-9"
        @click="toggleLocale"
      >
        <Languages aria-hidden="true" />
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
    data-shell-trigger="locale"
    :aria-label="actionLabel"
    :title="actionLabel"
    class="size-10 rounded-lg text-muted-foreground md:size-9"
    @click="toggleLocale"
  >
    <Languages aria-hidden="true" />
  </Button>
</template>
