<script setup lang="ts">
import { ChevronRight, Search, SlidersHorizontal, Maximize, Minimize } from '@lucide/vue';
import { useFullscreen } from '@vueuse/core';
import {
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from 'reka-ui';
import { toast } from 'vue-sonner';
import HeaderAccount from './HeaderAccount.vue';
defineProps<{ title: string; parent: string }>();
const emit = defineEmits<{ search: []; settings: [] }>();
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
  <header class="flex h-14 shrink-0 items-center gap-4 bg-card pr-6 pl-8">
    <nav
      aria-label="面包屑"
      class="flex items-center gap-2.5 whitespace-nowrap text-xs text-stone-500"
    >
      <span>{{ parent }}</span
      ><ChevronRight :size="12" aria-hidden="true" /><span
        aria-current="page"
        class="font-normal"
        >{{ title }}</span
      >
    </nav>
    <div class="ml-auto flex items-center gap-2">
      <button
        type="button"
        aria-label="搜索菜单"
        :aria-keyshortcuts="isMac ? 'Meta+K' : 'Control+K'"
        class="mr-2 flex h-9 w-[208px] items-center gap-2 rounded-lg border border-border/70 bg-background px-3 text-[13px] text-muted-foreground hover:bg-stone-200/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        @click="emit('search')"
      >
        <Search :size="16" aria-hidden="true" /><span>搜索菜单...</span
        ><kbd class="ml-auto pl-2 font-sans text-[11px] text-stone-500">{{
          isMac ? '⌘ K' : 'Ctrl K'
        }}</kbd>
      </button>
      <!-- AI modified: shared delayed hints support pointer and keyboard users without changing toolbar spacing. -->
      <TooltipProvider :delay-duration="350" ignore-non-keyboard-focus>
        <TooltipRoot>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="size-9 rounded-lg text-muted-foreground aria-disabled:opacity-50"
              :aria-disabled="!canFullscreen || isFullscreenPending"
              :aria-label="fullscreenLabel"
              :aria-pressed="isFullscreen"
              @click="toggleFullscreen"
              ><component :is="isFullscreen ? Minimize : Maximize" aria-hidden="true"
            /></Button>
          </TooltipTrigger>
          <TooltipPortal>
            <TooltipContent
              side="bottom"
              :side-offset="8"
              class="shell-popover z-50 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground shadow-sm"
            >
              {{ fullscreenHint }}
            </TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
        <TooltipRoot>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="size-9 rounded-lg text-muted-foreground"
              aria-label="显示偏好"
              @click="emit('settings')"
              ><SlidersHorizontal aria-hidden="true"
            /></Button>
          </TooltipTrigger>
          <TooltipPortal>
            <TooltipContent
              side="bottom"
              :side-offset="8"
              class="shell-popover z-50 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground shadow-sm"
            >
              显示偏好
            </TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
      </TooltipProvider>
      <div class="ml-2 border-l border-border pl-3">
        <HeaderAccount />
      </div>
    </div>
  </header>
</template>
