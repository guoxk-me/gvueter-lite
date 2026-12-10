<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { useOverlayFocus } from './use-overlay-focus';
import { Check, Monitor, Moon, Sun, X } from '@lucide/vue';
import {
  accentPresets,
  uiDensities,
  visualAssistModes,
  useDisplayPreferences,
  type ColorMode,
} from '@/composables/use-display-preferences';
import { useAppI18n, type LocalePreference } from '@/locales';

const open = defineModel<boolean>('open', { required: true });
const restoreFocus = useOverlayFocus(open, 'button[data-shell-trigger="preferences"]');
const collapsed = defineModel<boolean>('collapsed', { required: true });
const showTabs = defineModel<boolean>('showTabs', { required: true });
defineProps<{ isMobile: boolean; canRememberPreferences: boolean }>();
const emit = defineEmits<{ reset: [] }>();

const { t } = useAppI18n();
const preferences = useDisplayPreferences();

function updateVisualAssist(choice: unknown) {
  const mode = visualAssistModes.find((option) => option === choice);
  if (mode) preferences.visualAssist.value = mode;
}

const swatch = {
  neutral: '#6d5aec',
  blue: '#2563eb',
  emerald: '#047857',
  violet: '#7c3aed',
  amber: '#b45309',
  rose: '#be123c',
};

const systemModeLabel = computed(() =>
  preferences.systemColorMode.value === 'dark'
    ? t('preferences.colorMode.dark')
    : t('preferences.colorMode.light'),
);

const browserLocaleLabel = computed(() =>
  t(`preferences.locale.${preferences.browserLocale.value}`),
);

const selectedLocaleLabel = computed(() =>
  preferences.localePreference.value === 'auto'
    ? t('preferences.locale.autoOption', { locale: browserLocaleLabel.value })
    : t(`preferences.locale.${preferences.localePreference.value}`),
);

const colorModeOptions = computed(() => [
  { value: 'light' as ColorMode, label: t('preferences.colorMode.light'), icon: Sun },
  { value: 'dark' as ColorMode, label: t('preferences.colorMode.dark'), icon: Moon },
  { value: 'system' as ColorMode, label: t('preferences.colorMode.system'), icon: Monitor },
]);

function updateLocale(value: unknown) {
  if (value === 'auto' || value === 'zh-CN' || value === 'en-US') {
    preferences.setLocale(value as LocalePreference);
  }
}
</script>
<template>
  <Dialog v-model:open="open"
    ><DialogContent
      @close-auto-focus.prevent="restoreFocus"
      :show-close-button="false"
      overlay-class="shell-overlay"
      class="shell-theme shell-drawer inset-y-0 right-0 left-auto flex h-dvh max-h-dvh w-[340px] max-w-full translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-[340px]"
    >
      <DialogHeader
        class="shrink-0 flex-row items-center justify-between border-b border-border/70 px-5 py-3"
        ><DialogTitle class="text-base font-semibold">{{ t('preferences.title') }}</DialogTitle
        ><DialogClose as-child
          ><Button
            variant="ghost"
            size="icon"
            class="size-10 md:size-8"
            :aria-label="t('preferences.closeLabel')"
            ><X aria-hidden="true" /></Button></DialogClose
      ></DialogHeader>
      <DialogDescription class="sr-only">{{ t('preferences.description') }}</DialogDescription>
      <div class="overflow-y-auto px-5 py-4">
        <div class="space-y-4">
          <p class="text-xs font-medium tracking-wide text-muted-foreground">
            {{ t('preferences.sections.appearance') }}
          </p>
          <div class="space-y-2">
            <p class="text-[13px] leading-5 text-foreground">
              {{ t('preferences.colorMode.label') }}
            </p>
            <div
              role="group"
              :aria-label="t('preferences.colorMode.label')"
              class="grid grid-cols-3 gap-1.5 rounded-lg bg-secondary/70 p-1"
            >
              <Button
                v-for="option in colorModeOptions"
                :key="option.value"
                variant="ghost"
                type="button"
                size="sm"
                :aria-pressed="preferences.colorMode.value === option.value"
                class="min-h-10 gap-1.5 rounded-md px-2 text-xs md:min-h-8"
                :class="
                  preferences.colorMode.value === option.value
                    ? 'bg-card font-medium text-foreground shadow-2xs hover:bg-card'
                    : 'text-muted-foreground hover:bg-transparent hover:text-foreground'
                "
                @click="preferences.setColorMode(option.value, { kind: 'fade' })"
              >
                <component :is="option.icon" :size="14" aria-hidden="true" class="shrink-0" />
                <span class="truncate">{{ option.label }}</span>
              </Button>
            </div>
            <p class="text-xs text-muted-foreground">
              {{ t('preferences.colorMode.systemHint', { mode: systemModeLabel }) }}
            </p>
          </div>
          <div class="space-y-2">
            <p class="text-[13px]">{{ t('shell.tools.accent') }}</p>
            <div role="group" :aria-label="t('shell.tools.accent')" class="grid grid-cols-6 gap-1">
              <Button
                v-for="preset in accentPresets"
                :key="preset"
                variant="ghost"
                size="icon"
                class="size-full min-h-11"
                :aria-label="t('shell.tools.' + preset)"
                :title="t('shell.tools.' + preset)"
                :aria-pressed="preferences.accent.value === preset"
                @click="preferences.accent.value = preset"
              >
                <span
                  class="grid size-6 place-items-center rounded-full"
                  :style="{ backgroundColor: swatch[preset] }"
                  ><Check
                    v-if="preferences.accent.value === preset"
                    aria-hidden="true"
                    class="size-4 text-white"
                /></span>
              </Button>
            </div>
          </div>
          <div role="group" :aria-label="t('shell.tools.density')" class="flex items-center gap-2">
            <span class="mr-auto text-[13px] leading-5 font-normal text-foreground">{{
              t('shell.tools.density')
            }}</span>
            <Button
              v-for="choice in uiDensities"
              :key="choice"
              size="sm"
              class="min-h-10 md:min-h-7"
              :variant="preferences.density.value === choice ? 'secondary' : 'ghost'"
              :aria-pressed="preferences.density.value === choice"
              @click="preferences.density.value = choice"
              >{{ t('shell.tools.' + choice) }}</Button
            >
          </div>
          <div class="space-y-2">
            <Label for="visual-assist" class="text-[13px] leading-5 font-normal text-foreground">{{
              t('shell.tools.visualAssist')
            }}</Label>
            <Select
              :model-value="preferences.visualAssist.value"
              @update:model-value="updateVisualAssist"
            >
              <SelectTrigger id="visual-assist" class="min-h-11 w-full md:min-h-9"
                ><SelectValue>{{
                  t('shell.tools.' + preferences.visualAssist.value)
                }}</SelectValue></SelectTrigger
              >
              <SelectContent position="popper" :collision-padding="8" class="shell-theme"
                ><SelectItem
                  class="min-h-11 md:min-h-8"
                  v-for="mode in visualAssistModes"
                  :value="mode"
                  :key="mode"
                  >{{ t('shell.tools.' + mode) }}</SelectItem
                ></SelectContent
              >
            </Select>
          </div>
          <div class="space-y-2">
            <Label
              for="preference-locale"
              class="text-[13px] leading-5 font-normal text-foreground"
            >
              {{ t('preferences.locale.label') }}
            </Label>
            <Select
              :model-value="preferences.localePreference.value"
              @update:model-value="updateLocale"
            >
              <SelectTrigger id="preference-locale" class="min-h-11 w-full md:min-h-9">
                <SelectValue>{{ selectedLocaleLabel }}</SelectValue>
              </SelectTrigger>
              <SelectContent position="popper" :collision-padding="8" class="shell-theme">
                <SelectGroup>
                  <SelectItem value="auto">{{
                    t('preferences.locale.autoOption', { locale: browserLocaleLabel })
                  }}</SelectItem>
                  <SelectItem value="zh-CN">{{ t('preferences.locale.zh-CN') }}</SelectItem>
                  <SelectItem value="en-US">{{ t('preferences.locale.en-US') }}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Separator class="my-4" />

        <div>
          <p class="mb-1 text-xs font-medium tracking-wide text-muted-foreground">
            {{ t('preferences.sections.layout') }}
          </p>
          <!-- AI modified: full-width labels make the preference rows tappable without duplicate toggle handlers. -->
          <Label
            for="sidebar-collapsed"
            class="min-h-14 justify-between gap-4 py-4 text-[13px] leading-5 font-normal text-foreground"
            :class="isMobile ? 'cursor-default' : 'cursor-pointer'"
          >
            <span
              >{{ t('preferences.sidebarCollapsed')
              }}<span v-if="isMobile" class="mt-1 block text-xs text-muted-foreground">{{
                t('preferences.desktopOnly')
              }}</span></span
            >
            <Switch
              id="sidebar-collapsed"
              class="shell-preference-switch"
              v-model="collapsed"
              :disabled="isMobile"
            />
          </Label>
          <Label
            for="show-page-tabs"
            class="min-h-14 cursor-pointer justify-between gap-4 py-4 text-[13px] leading-5 font-normal text-foreground"
          >
            <span>{{ t('preferences.showTabs') }}</span>
            <Switch id="show-page-tabs" class="shell-preference-switch" v-model="showTabs" />
          </Label>
        </div>

        <p class="mt-4 text-xs leading-relaxed text-muted-foreground">
          {{
            canRememberPreferences
              ? t('preferences.storageAvailable')
              : t('preferences.storageUnavailable')
          }}
        </p>
        <!-- AI modified: reset the same saved preferences while keeping focus in the drawer. -->
        <Button
          variant="outline"
          class="mt-4 h-10 w-full text-[13px] active:bg-accent md:h-9"
          @click="emit('reset')"
          >{{ t('preferences.resetDefaults') }}</Button
        >
      </div>
    </DialogContent></Dialog
  >
</template>
