<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef } from 'vue';

import { Button } from '@/components/ui/button';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

import { ChevronRight, Search, SlidersHorizontal, Maximize, Minimize, Menu } from '@lucide/vue';
import { useFullscreen } from '@vueuse/core';
import { toast } from 'vue-sonner';
import HeaderAccount from './HeaderAccount.vue';
defineProps<{ title: string; parent: string; isNavigationOpen: boolean; isModalOpen: boolean }>();
const emit = defineEmits<{ search: []; settings: []; menu: [] }>();
const { isFullscreen, isSupported, toggle } = useFullscreen();
// AI modified: advertise the platform's search modifier without changing the existing shortcut behavior.
const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
const isFullscreenPending = shallowRef(false);
const canFullscreen = computed(() => isSupported.value && document.fullscreenEnabled !== false);
const fullscreenLabel = computed(() => (isFullscreen.value ? '退出全屏' : '全屏显示'));
const fullscreenHint = computed(() =>
  canFullscreen.value ? fullscreenLabel.value : '当前浏览器不支持全屏',
);
async function toggleFullscreen() {
  // AI modified: ignore repeat requests while the browser changes mode and report the failed direction.
  if (!canFullscreen.value || isFullscreenPending.value) return;
  const wasFullscreen = isFullscreen.value;
  isFullscreenPending.value = true;
  try {
    await toggle();
  } catch {
    toast.error(
      wasFullscreen
        ? '无法退出全屏，请使用浏览器的退出全屏操作。'
        : '无法进入全屏，请检查浏览器设置。',
    );
  } finally {
    isFullscreenPending.value = false;
  }
}
// AI modified: a compact, borderless header groups the quiet breadcrumb with the page tabs below.
</script>
<template>
  <!-- AI modified: shared shadcn-vue controls preserve the shell interaction contract. -->
  <!-- AI modified: shared content gutters and compact tools keep the header aligned at each viewport width. -->
  <header
    class="flex h-14 min-w-0 shrink-0 items-center gap-2 bg-card px-3 md:gap-4 md:px-[var(--shell-content-gutter)]"
  >
    <Button
      variant="ghost"
      size="icon"
      class="size-10 shrink-0 md:hidden"
      aria-label="打开导航菜单"
      aria-controls="mobile-navigation"
      :aria-expanded="isNavigationOpen"
      @click="emit('menu')"
    >
      <Menu aria-hidden="true" />
    </Button>
    <nav
      aria-label="面包屑"
      class="flex min-w-0 items-center gap-2.5 whitespace-nowrap text-xs text-stone-500"
    >
      <span class="hidden md:inline">{{ parent }}</span
      ><ChevronRight :size="12" aria-hidden="true" class="hidden shrink-0 md:block" />
      <h1 id="shell-page-title" aria-current="page" class="truncate font-normal">{{ title }}</h1>
    </nav>
    <!-- AI modified: keep 8px between tools and a modest 12px separation around the search and account groups. -->
    <div class="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
      <Button
        variant="ghost"
        type="button"
        aria-label="搜索菜单"
        :aria-keyshortcuts="isMac ? 'Meta+K' : 'Control+K'"
        class="flex size-10 items-center justify-center gap-2 rounded-lg text-[13px] text-muted-foreground hover:bg-stone-200/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-9 lg:mr-1 lg:w-[208px] lg:justify-start lg:border lg:border-border/70 lg:bg-background lg:px-3"
        @click="emit('search')"
      >
        <Search :size="16" aria-hidden="true" /><span class="hidden lg:inline">搜索菜单...</span
        ><kbd class="ml-auto hidden pl-2 font-sans text-xs text-muted-foreground lg:block">{{
          isMac ? '⌘ K' : 'Ctrl K'
        }}</kbd>
      </Button>
      <!-- AI modified: shared delayed hints support pointer and keyboard users without changing toolbar spacing. -->
      <TooltipProvider :delay-duration="350" ignore-non-keyboard-focus>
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
              class="size-10 rounded-lg text-muted-foreground md:size-9"
              aria-label="显示偏好"
              @click="emit('settings')"
              ><SlidersHorizontal aria-hidden="true"
            /></Button>
          </TooltipTrigger>

          <TooltipContent side="bottom" :side-offset="8" class="shell-popover">
            显示偏好
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <div class="ml-1 border-l border-border pl-1 md:pl-2">
        <HeaderAccount :is-modal-open="isModalOpen" />
      </div>
    </div>
  </header>
</template>
