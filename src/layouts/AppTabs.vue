<script setup lang="ts">
import { House, X } from '@lucide/vue';
import {
  ContextMenuRoot,
  ContextMenuTrigger,
  ContextMenuPortal,
  ContextMenuContent,
  ContextMenuItem,
} from 'reka-ui';
import { RouterLink } from 'vue-router';
import type { PageTab } from './use-shell-navigation';
const props = defineProps<{ tabs: PageTab[]; activeName?: string; busy: boolean }>();
const emit = defineEmits<{ close: [names: string[]] }>();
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
// AI modified: active labels remain visible when the open-tab strip overflows; links retain browser navigation semantics.
watch(
  () => [props.activeName, props.tabs.length],
  async () => {
    await nextTick();
    const active = tabbar.value?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  },
);
</script>
<template>
  <!-- AI modified: subtract the tab's 12px inset and 1px border from the shared 32px content baseline. -->
  <div
    class="relative flex h-11 shrink-0 items-end bg-card pr-6 pl-[calc(1.25rem-1px)] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:h-px before:bg-border"
  >
    <nav
      ref="tabbar"
      aria-label="已打开的页面"
      class="relative flex h-full min-w-0 flex-1 items-end gap-1 overflow-x-auto [scrollbar-width:none]"
    >
      <!-- AI modified: each context menu targets the clicked tab, including inactive tabs, without navigating first. -->
      <ContextMenuRoot v-for="tab in tabs" :key="tab.name">
        <ContextMenuTrigger as-child>
          <div
            :data-page-tab="tab.name"
            :data-active="tab.name === activeName"
            @keydown="openKeyboardMenu"
            class="shell-page-tab group relative flex h-9 shrink-0 items-center rounded-t-lg border text-[13px] transition-colors duration-150 motion-reduce:transition-none"
            :class="
              tab.name === activeName
                ? 'border-border border-b-background bg-background font-medium text-accent-foreground'
                : 'border-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground'
            "
          >
            <!-- AI modified: the link fills the entire tab surface; the close control remains a separate button. -->
            <RouterLink
              :to="tab.fullPath"
              :data-tab-name="tab.name"
              :aria-current="tab.name === activeName ? 'page' : undefined"
              class="flex h-full items-center gap-2 rounded-t-lg px-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              :class="tab.name !== 'home' && 'pr-9'"
              ><House v-if="tab.name === 'home'" :size="14" aria-hidden="true" />{{
                tab.title
              }}</RouterLink
            >
            <!-- AI modified: expand the close target while preserving its icon center and tab width. -->
            <button
              v-if="tab.name !== 'home'"
              type="button"
              :aria-label="`关闭${tab.title}标签`"
              :disabled="busy"
              class="shell-tab-close absolute inset-y-0 right-[3px] my-auto flex size-6 items-center justify-center rounded-md text-stone-500 transition-opacity duration-150 hover:bg-stone-200/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 motion-reduce:transition-none"
              :class="
                tab.name !== activeName &&
                'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'
              "
              @click="emit('close', [tab.name])"
            >
              <X :size="12" aria-hidden="true" />
            </button>
          </div>
        </ContextMenuTrigger>
        <ContextMenuPortal
          ><ContextMenuContent
            :side-offset="6"
            :data-tab-menu="tab.name"
            @close-auto-focus.prevent="restoreMenuFocus(tab.name)"
            class="shell-theme shell-popover z-50 min-w-36 rounded-[10px] border border-border bg-popover p-1 text-[13px] text-muted-foreground shadow-[0_6px_20px_-6px_#1c19171f]"
          >
            <ContextMenuItem
              class="cursor-default rounded px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:opacity-40"
              :disabled="busy || tab.name === 'home'"
              @select="emit('close', [tab.name])"
              >关闭当前</ContextMenuItem
            >
            <ContextMenuItem
              class="cursor-default rounded px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:opacity-40"
              :disabled="
                busy ||
                !tabs.some((pageTab) => pageTab.name !== 'home' && pageTab.name !== tab.name)
              "
              @select="
                emit(
                  'close',
                  tabs
                    .filter((pageTab) => pageTab.name !== tab.name)
                    .map((pageTab) => pageTab.name),
                )
              "
              >关闭其他</ContextMenuItem
            >
            <ContextMenuItem
              class="cursor-default rounded px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:opacity-40"
              :disabled="busy || tabs.length === 1"
              @select="
                emit(
                  'close',
                  tabs.map((tab) => tab.name),
                )
              "
              >关闭全部</ContextMenuItem
            >
          </ContextMenuContent></ContextMenuPortal
        >
      </ContextMenuRoot>
    </nav>
  </div>
</template>

<style scoped>
/* AI modified: short separators distinguish inactive pages without outlining every tab. */
.shell-page-tab[data-active='false']:not(:last-child)::after {
  content: '';
  position: absolute;
  right: -3px;
  top: 10px;
  height: 14px;
  width: 1px;
  background: var(--border);
}
.shell-page-tab:hover::after,
.shell-page-tab:focus-within::after,
.shell-page-tab:has(+ [data-active='true'])::after {
  opacity: 0;
}
/* AI modified: touch users need a visible close control without hover. */
@media (hover: none) {
  .shell-tab-close {
    opacity: 1;
    pointer-events: auto;
  }
}
</style>
