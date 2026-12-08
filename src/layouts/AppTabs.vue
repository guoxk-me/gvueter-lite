<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { nextTick, shallowRef, useTemplateRef, watch } from 'vue';

import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
} from '@/components/ui/context-menu';
import { Button } from '@/components/ui/button';

import { House, Pin, X, Expand } from '@lucide/vue';
import { useResizeObserver } from '@vueuse/core';
import { RouterLink } from 'vue-router';
import { useAppI18n } from '../locales';
import type { PageTab } from './use-shell-navigation';
const props = defineProps<{
  tabs: PageTab[];
  activeName?: string;
  busy: boolean;
  dirtyTabs: ReadonlySet<string>;
  refreshableTabs: ReadonlySet<string>;
}>();
const emit = defineEmits<{
  close: [names: string[]];
  refresh: [name: string];
  togglePin: [name: string];
  maximize: [];
  move: [source: string, target: string];
}>();
const { t } = useAppI18n();
const draggedTab = shallowRef('');
const tabbar = useTemplateRef<HTMLElement>('tabbar');
// AI modified: removed tabs and closing menus return focus to a surviving page link, not the document body.
function focusTab(name = props.activeName) {
  const links = [...(tabbar.value?.querySelectorAll<HTMLAnchorElement>('a[data-tab-name]') ?? [])];
  const target =
    links.find((link) => link.dataset.tabName === name) ??
    links.find((link) => link.getAttribute('aria-current') === 'page') ??
    links[0];
  target?.focus({ preventScroll: true });
}
async function restoreMenuFocus(name: string) {
  await nextTick();
  focusTab(name);
}
watch(
  () => props.tabs.map((tab) => tab.name),
  async (names) => {
    // AI modified: portal menu items belong to a tab too, even when deleting that tab unmounts its focus scope.
    const focusedOwner =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.closest('[data-page-tab], [data-tab-menu]')
        : null;
    const focusedTab =
      focusedOwner?.getAttribute('data-page-tab') ?? focusedOwner?.getAttribute('data-tab-menu');
    if (!focusedTab || names.includes(focusedTab)) return;
    await nextTick();
    focusTab();
  },
);
// AI modified: expose the same context menu to keyboard users when the browser does not emit contextmenu for Shift+F10.
function openKeyboardMenu(event: KeyboardEvent) {
  if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
  if (!(event.currentTarget instanceof HTMLElement)) return;
  event.preventDefault();
  const bounds = event.currentTarget.getBoundingClientRect();
  event.currentTarget.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.left,
      clientY: bounds.bottom,
    }),
  );
}
// AI modified: track both scrolling and available width so the selected tab survives breakpoint and sidebar changes.
const canScrollLeft = shallowRef(false);
const canScrollRight = shallowRef(false);
function updateScrollHints() {
  const strip = tabbar.value;
  if (!strip) return;
  canScrollLeft.value = strip.scrollLeft > 1;
  canScrollRight.value = strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1;
}
function revealActiveTab() {
  const active = tabbar.value?.querySelector<HTMLElement>('[data-active="true"]');
  active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  updateScrollHints();
}
useResizeObserver(tabbar, revealActiveTab);
watch(
  () => [props.activeName, ...props.tabs.map((tab) => tab.name)],
  async () => {
    await nextTick();
    revealActiveTab();
  },
);
</script>
<template>
  <!-- AI modified: shared shadcn-vue controls preserve the shell interaction contract. -->
  <!-- AI modified: align tab labels with the responsive content gutter using borderless soft pill tabs. -->
  <div
    class="relative flex h-10 min-w-0 shrink-0 items-center bg-card pr-[var(--shell-content-gutter)] pl-[calc(var(--shell-content-gutter)-10px)] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:h-px before:bg-border/50"
  >
    <nav
      ref="tabbar"
      @scroll.passive="updateScrollHints"
      :aria-label="t('nav.tabs.navLabel')"
      class="relative flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
    >
      <!-- AI modified: each context menu targets the clicked tab, including inactive tabs, without navigating first. -->
      <ContextMenu v-for="(tab, index) in tabs" :key="tab.name">
        <ContextMenuTrigger as-child>
          <div
            :draggable="!busy && !tab.pinned"
            @dragstart="
              draggedTab = tab.name;
              $event.dataTransfer?.setData('text/plain', tab.name);
            "
            @dragend="draggedTab = ''"
            @dragover="!tab.pinned && draggedTab && $event.preventDefault()"
            @drop.prevent="
              emit('move', draggedTab, tab.name);
              draggedTab = '';
            "
            @auxclick.middle.prevent="!busy && !tab.pinned && emit('close', [tab.name])"
            :data-page-tab="tab.name"
            :data-active="tab.name === activeName"
            @keydown="openKeyboardMenu"
            class="shell-page-tab group relative flex h-7 shrink-0 items-center rounded-md text-[12.5px] transition-colors duration-150 motion-reduce:transition-none"
            :class="
              tab.name === activeName
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
            "
          >
            <!-- AI modified: the link fills the entire tab surface; the close control remains a separate button. -->
            <RouterLink
              :draggable="false"
              :to="tab.fullPath"
              :data-tab-name="tab.name"
              :aria-current="tab.name === activeName ? 'page' : undefined"
              class="flex h-full items-center gap-1.5 rounded-md px-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              :class="!tab.pinned && 'pr-9 md:pr-8'"
              ><House v-if="tab.name === 'home'" :size="13.5" aria-hidden="true" /><Pin
                v-else-if="tab.pinned"
                :size="12"
                aria-hidden="true" />{{ tab.title
              }}<span
                v-if="dirtyTabs.has(tab.name)"
                class="size-1.5 rounded-full bg-primary"
                role="img"
                :aria-label="t('nav.tabs.unsaved')"
            /></RouterLink>
            <!-- AI modified: reserve more room for touch close controls without crowding the page label. -->
            <Button
              variant="ghost"
              v-if="!tab.pinned"
              type="button"
              :aria-label="t('nav.tabs.closeTabLabel', { title: tab.title })"
              :disabled="busy"
              size="icon"
              class="shell-tab-close absolute inset-y-0 right-[3px] my-auto flex size-7 items-center justify-center rounded-md text-muted-foreground transition-opacity duration-150 hover:bg-primary/12 hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 md:size-5 motion-reduce:transition-none"
              :class="
                tab.name !== activeName &&
                'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'
              "
              @click="emit('close', [tab.name])"
            >
              <X :size="12" aria-hidden="true" />
            </Button>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent
          :side-offset="6"
          :data-tab-menu="tab.name"
          @close-auto-focus.prevent="restoreMenuFocus(tab.name)"
          class="shell-theme shell-popover min-w-36 rounded-xl border border-border/60 bg-popover p-1 text-[13px] text-muted-foreground shadow-[var(--shell-shadow-popover)]"
        >
          <ContextMenuGroup>
            <ContextMenuItem
              class="min-h-11 md:min-h-0"
              v-if="tab.name !== 'home'"
              :disabled="busy"
              @select="emit('togglePin', tab.name)"
              >{{ t(tab.pinned ? 'shell.tools.unpin' : 'shell.tools.pin') }}</ContextMenuItem
            >
            <ContextMenuItem
              v-if="activeName === tab.name && refreshableTabs.has(tab.name)"
              class="min-h-11 md:min-h-0"
              :disabled="busy"
              @select="emit('refresh', tab.name)"
            >
              {{ t('nav.tabs.refresh') }}
            </ContextMenuItem>
            <!-- AI modified: touch menu rows match the 44px mobile actions while desktop stays compact. -->
            <ContextMenuItem
              class="flex min-h-11 cursor-default items-center rounded px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:opacity-40 md:min-h-0"
              :disabled="busy || tab.pinned"
              @select="emit('close', [tab.name])"
              >{{ t('nav.tabs.closeCurrent') }}</ContextMenuItem
            >
            <ContextMenuItem
              class="flex min-h-11 cursor-default items-center rounded px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:opacity-40 md:min-h-0"
              :disabled="
                busy || !tabs.some((pageTab) => !pageTab.pinned && pageTab.name !== tab.name)
              "
              @select="
                emit(
                  'close',
                  tabs
                    .filter((pageTab) => pageTab.name !== tab.name)
                    .map((pageTab) => pageTab.name),
                )
              "
              >{{ t('nav.tabs.closeOthers') }}</ContextMenuItem
            >
            <ContextMenuItem
              class="min-h-11 md:min-h-0"
              :disabled="busy || !tabs.slice(0, index).some((entry) => !entry.pinned)"
              @select="
                emit(
                  'close',
                  tabs.slice(0, index).map((entry) => entry.name),
                )
              "
              >{{ t('shell.tools.closeLeft') }}</ContextMenuItem
            >
            <ContextMenuItem
              class="min-h-11 md:min-h-0"
              :disabled="busy || !tabs.slice(index + 1).some((entry) => !entry.pinned)"
              @select="
                emit(
                  'close',
                  tabs.slice(index + 1).map((entry) => entry.name),
                )
              "
              >{{ t('shell.tools.closeRight') }}</ContextMenuItem
            >
            <ContextMenuItem
              class="flex min-h-11 cursor-default items-center rounded px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:opacity-40 md:min-h-0"
              :disabled="busy || !tabs.some((tab) => !tab.pinned)"
              @select="
                emit(
                  'close',
                  tabs.map((tab) => tab.name),
                )
              "
              >{{ t('nav.tabs.closeAll') }}</ContextMenuItem
            >
          </ContextMenuGroup></ContextMenuContent
        >
      </ContextMenu>
    </nav>
    <Button
      size="icon"
      variant="ghost"
      class="ml-1 size-8 shrink-0"
      data-content-maximize
      :aria-label="t('shell.tools.maximize')"
      :title="t('shell.tools.maximize')"
      @click="emit('maximize')"
      ><Expand :size="15"
    /></Button>
    <!-- AI modified: subtle non-interactive edges expose hidden tabs without consuming toolbar space. -->
    <span
      v-if="canScrollLeft"
      aria-hidden="true"
      data-scroll-edge="start"
      class="pointer-events-none absolute inset-y-px left-[calc(var(--shell-content-gutter)-13px)] w-3 bg-linear-to-r from-card to-transparent"
    />
    <span
      v-if="canScrollRight"
      aria-hidden="true"
      data-scroll-edge="end"
      class="pointer-events-none absolute inset-y-px right-[calc(var(--shell-content-gutter)+36px)] w-3 bg-linear-to-l from-card to-transparent"
    />
  </div>
</template>

<style scoped>
/* AI modified: touch users need a visible close control without hover. */
@media (hover: none) {
  .shell-tab-close {
    opacity: 1;
    pointer-events: auto;
  }
}
</style>
