<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { RouterLink } from 'vue-router';
import type { MenuGroup, ShellPage } from '@/router/page-meta';
import { computed, defineAsyncComponent, shallowRef } from 'vue';

import { Button } from '@/components/ui/button';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { ColorModeSwitcher, LocaleSwitcher } from '@/components/preferences';

import {
  ChevronRight,
  Search,
  SlidersHorizontal,
  Maximize,
  Minimize,
  Menu,
  Expand,
} from '@lucide/vue';
import { useFullscreen } from '@vueuse/core';
import { toast } from 'vue-sonner';
import { useAppI18n } from '../locales';
import type { AiActivity } from '@/features/ai/use-ai-assistant';
const AiLauncher = __AI_ENABLED__
  ? defineAsyncComponent(() => import('@/features/ai/AiLauncher.vue'))
  : undefined;
defineProps<{
  aiActivity?: AiActivity;
  title: string;
  parents: MenuGroup[];
  parentPage?: ShellPage;
  isNavigationOpen: boolean;
  showMaximize: boolean;
}>();
const emit = defineEmits<{
  assistant: [];
  search: [group?: MenuGroup];
  settings: [];
  menu: [];
  maximize: [];
}>();
const { t } = useAppI18n();
const { isFullscreen, isSupported, toggle } = useFullscreen();
// AI modified: advertise the platform's search modifier without changing the existing shortcut behavior.
const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
const isFullscreenPending = shallowRef(false);
const canFullscreen = computed(() => isSupported.value && document.fullscreenEnabled !== false);
const fullscreenLabel = computed(() =>
  isFullscreen.value ? t('nav.fullscreenExit') : t('nav.fullscreenEnter'),
);
const fullscreenHint = computed(() =>
  canFullscreen.value ? fullscreenLabel.value : t('nav.fullscreenUnsupported'),
);
async function toggleFullscreen() {
  // AI modified: ignore repeat requests while the browser changes mode and report the failed direction.
  if (!canFullscreen.value || isFullscreenPending.value) return;
  const wasFullscreen = isFullscreen.value;
  isFullscreenPending.value = true;
  try {
    await toggle();
  } catch {
    toast.error(wasFullscreen ? t('nav.fullscreenExitFailed') : t('nav.fullscreenEnterFailed'));
  } finally {
    isFullscreenPending.value = false;
  }
}
defineExpose({ isFullscreen, canFullscreen, toggleFullscreen });
// AI modified: a compact, borderless header groups the quiet breadcrumb with the page tabs below.
</script>
<template>
  <!-- AI modified: shared shadcn-vue controls preserve the shell interaction contract. -->
  <!-- AI modified: shared content gutters and compact tools keep the header aligned at each viewport width. -->
  <header
    class="flex h-14 min-w-0 shrink-0 items-center gap-1 bg-card px-1.5 sm:gap-2 sm:px-3 md:gap-4 md:px-[var(--shell-content-gutter)]"
  >
    <Button
      variant="ghost"
      size="icon"
      class="size-10 shrink-0 md:hidden"
      :aria-label="t('nav.openMobileNav')"
      aria-controls="mobile-navigation"
      :aria-expanded="isNavigationOpen"
      @click="emit('menu')"
    >
      <Menu aria-hidden="true" />
    </Button>
    <nav
      :aria-label="t('nav.breadcrumbLabel')"
      class="flex min-w-0 items-center gap-2.5 whitespace-nowrap text-xs text-muted-foreground"
    >
      <template v-if="!parents.length">
        <RouterLink to="/" class="hidden truncate hover:underline md:inline">{{
          t('nav.workspace')
        }}</RouterLink>
        <ChevronRight :size="12" aria-hidden="true" class="hidden shrink-0 opacity-60 md:block" />
      </template>
      <!-- AI modified: a structural ancestor opens its permitted destinations without inventing a landing page. -->
      <template v-for="parent in parents" :key="parent">
        <Button
          variant="link"
          :aria-label="t('nav.search.groupAction', { group: t('nav.groups.' + parent) })"
          aria-haspopup="dialog"
          class="hidden h-auto min-w-0 truncate p-0 text-xs font-normal text-muted-foreground hover:text-foreground md:inline-block"
          @click="emit('search', parent)"
          >{{ t('nav.groups.' + parent) }}</Button
        >
        <ChevronRight :size="12" aria-hidden="true" class="hidden shrink-0 opacity-60 md:block" />
      </template>
      <template v-if="parentPage"
        ><RouterLink :to="parentPage.path" class="hidden truncate hover:underline md:inline">{{
          t(parentPage.meta.titleKey)
        }}</RouterLink
        ><ChevronRight :size="12" class="hidden shrink-0 md:block" aria-hidden="true"
      /></template>
      <h1
        id="shell-page-title"
        aria-current="page"
        :title="title"
        class="line-clamp-2 wrap-anywhere whitespace-normal font-medium text-foreground sm:block sm:truncate"
      >
        {{ title }}
      </h1>
    </nav>
    <!-- AI modified: keep compact spacing across tools so mobile 320px viewports stay overflow-free. -->
    <div class="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 md:gap-2">
      <!-- AI modified: size the translated hint and shortcut together to keep adjacent tools clear. -->
      <Button
        variant="ghost"
        type="button"
        data-shell-trigger="menu-search"
        :aria-label="t('nav.search.buttonLabel')"
        :aria-keyshortcuts="isMac ? 'Meta+K' : 'Control+K'"
        class="flex size-10 items-center justify-center gap-2 rounded-lg text-[13px] text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-9 lg:mr-1 lg:w-fit lg:min-w-[208px] lg:max-w-72 lg:justify-start lg:border-0 lg:bg-secondary lg:px-3 lg:hover:bg-border/70"
        @click="emit('search')"
      >
        <Search :size="16" aria-hidden="true" /><span class="hidden min-w-0 truncate lg:inline">{{
          t('nav.search.triggerPlaceholder')
        }}</span
        ><kbd
          class="ml-auto hidden shrink-0 pl-2 font-sans text-xs text-muted-foreground/80 lg:block"
          >{{ isMac ? '⌘ K' : 'Ctrl K' }}</kbd
        >
      </Button>
      <!-- AI modified: shared delayed hints support pointer and keyboard users without changing toolbar spacing. -->
      <TooltipProvider :delay-duration="350" ignore-non-keyboard-focus>
        <AiLauncher
          v-if="AiLauncher && aiActivity"
          :activity="aiActivity"
          @open="emit('assistant')"
        />
        <Tooltip v-if="showMaximize">
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              data-content-maximize
              class="size-10 rounded-lg text-muted-foreground md:size-9"
              :aria-label="t('shell.tools.maximize')"
              @click="emit('maximize')"
              ><Expand aria-hidden="true"
            /></Button>
          </TooltipTrigger>

          <TooltipContent side="bottom" :side-offset="8" class="shell-popover">
            {{ t('shell.tools.maximize') }}
          </TooltipContent>
        </Tooltip>
        <LocaleSwitcher with-tooltip />
        <ColorModeSwitcher with-tooltip />
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="hidden size-9 rounded-lg text-muted-foreground aria-disabled:opacity-50 md:inline-flex"
              :aria-disabled="!canFullscreen || isFullscreenPending"
              :aria-label="fullscreenLabel"
              :aria-pressed="isFullscreen"
              @click="toggleFullscreen"
              ><component :is="isFullscreen ? Minimize : Maximize" aria-hidden="true"
            /></Button>
          </TooltipTrigger>

          <TooltipContent side="bottom" :side-offset="8" class="shell-popover">
            {{ fullscreenHint }}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              data-shell-trigger="preferences"
              class="size-10 rounded-lg text-muted-foreground md:size-9"
              :aria-label="t('preferences.title')"
              @click="emit('settings')"
              ><SlidersHorizontal aria-hidden="true"
            /></Button>
          </TooltipTrigger>

          <TooltipContent side="bottom" :side-offset="8" class="shell-popover">
            {{ t('preferences.title') }}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  </header>
</template>
