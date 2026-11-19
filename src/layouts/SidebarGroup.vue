<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';

import { Button } from '@/components/ui/button';

import { Check, ChevronDown } from '@lucide/vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { RouterLink, useRoute } from 'vue-router';
import type { MenuGroup, ShellIcon as IconName, ShellPage } from '../router/routes';
import ShellIcon from './ShellIcon.vue';
import SidebarLink from './SidebarLink.vue';
const props = defineProps<{
  group: { id: MenuGroup; title: string; icon: IconName };
  pages: ShellPage[];
  collapsed: boolean;
}>();
const expanded = defineModel<boolean>('expanded', { required: true });
const flyout = defineModel<MenuGroup | null>('flyout', { required: true });
const branch = useTemplateRef<HTMLElement>('branch');
// AI modified: resolve the rendered control so component migration preserves flyout anchoring and focus.
const trigger = computed(() =>
  branch.value?.querySelector<HTMLButtonElement>('[data-sidebar-trigger]'),
);
// AI modified: inline content stays mounted during collapse, so flyouts need an independent ref.
const inlinePanel = useTemplateRef<HTMLElement>('inlinePanel');
const flyoutPanel = useTemplateRef<HTMLElement>('flyoutPanel');
const panel = computed(() => (props.collapsed ? flyoutPanel.value : inlinePanel.value));
const route = useRoute();
const top = shallowRef(0);
const left = shallowRef(80);
const isOpen = computed(() => (props.collapsed ? flyout.value === props.group.id : expanded.value));
const hasCurrent = computed(() => props.pages.some((page) => page.name === route.name));
let leaveTimer: ReturnType<typeof setTimeout> | undefined;
function close() {
  if (flyout.value === props.group.id) flyout.value = null;
}
async function open() {
  clearTimeout(leaveTimer);
  if (!props.collapsed) return;
  top.value = trigger.value?.getBoundingClientRect().top ?? 0;
  // AI modified: anchor the detached flyout to the visible sidebar, including horizontal scrolling.
  left.value = (trigger.value?.closest('aside')?.getBoundingClientRect().right ?? 72) + 8;
  flyout.value = props.group.id;
  await nextTick();
  top.value = Math.max(
    12,
    Math.min(top.value, window.innerHeight - (panel.value?.offsetHeight ?? 0) - 16),
  );
}
// AI modified: a fading-out menu must stop accepting focus before Vue removes it.
function hideLeavingMenu(element: Element) {
  element.setAttribute('inert', '');
  element.setAttribute('aria-hidden', 'true');
}
function leave() {
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => {
    if (!branch.value?.contains(document.activeElement)) close();
  }, 150);
}
function focusOut(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node) || !branch.value?.contains(event.relatedTarget))
    close();
}
async function enterSubmenu() {
  if (!props.collapsed) expanded.value = true;
  await open();
  await nextTick();
  panel.value?.querySelector<HTMLAnchorElement>('a')?.focus();
}
function escape(event: KeyboardEvent) {
  if (props.collapsed && isOpen.value) {
    // AI modified: only an open flyout consumes Escape; inline links let the mobile drawer dismiss.
    event.stopPropagation();
    trigger.value?.focus();
    close();
  }
}
// AI modified: the shell owns route-driven expansion; this group only dismisses its temporary flyout.
watch(
  () => route.fullPath,
  () => {
    if (props.collapsed && panel.value?.contains(document.activeElement)) trigger.value?.focus();
    close();
  },
  { immediate: true },
);
watch(() => props.collapsed, close);
useEventListener(window, 'resize', close);
// AI modified: keep an open flyout anchored while the sidebar column is animating.
useResizeObserver(branch, () => {
  if (props.collapsed && isOpen.value) void open();
});
onBeforeUnmount(() => clearTimeout(leaveTimer));
</script>
<template>
  <div
    ref="branch"
    @pointerenter="open"
    @pointerleave="leave"
    @focusout="focusOut"
    @keydown.esc="escape"
  >
    <!-- AI modified: emphasize the active branch consistently without competing with the selected child surface. -->
    <Button
      variant="ghost"
      data-sidebar-trigger
      type="button"
      :aria-label="group.title"
      :aria-expanded="isOpen"
      :aria-controls="collapsed ? `menu-${group.id}` : `inline-menu-${group.id}`"
      class="shell-menu-row h-auto justify-start border-0 relative overflow-hidden whitespace-nowrap flex items-center gap-3 rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      :class="[
        collapsed
          ? hasCurrent || isOpen
            ? 'border-violet-200/70'
            : 'border-transparent hover:border-border'
          : 'border-transparent',
        collapsed && (hasCurrent || isOpen)
          ? 'bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground'
          : hasCurrent
            ? 'text-accent-foreground hover:bg-stone-200/50'
            : 'text-muted-foreground hover:bg-stone-200/50 hover:text-foreground',
      ]"
      @focus="open"
      @click="collapsed ? open() : (expanded = !expanded)"
      @keydown.right.prevent="enterSubmenu"
      @keydown.down.prevent="enterSubmenu"
    >
      <ShellIcon
        :name="group.icon"
        :class="hasCurrent ? 'text-accent-foreground' : 'text-stone-500'"
      />
      <span :aria-hidden="collapsed" class="shell-menu-label flex min-w-0 flex-1 items-center"
        ><span>{{ group.title }}</span
        ><ChevronDown
          :size="13"
          aria-hidden="true"
          class="ml-auto transition-transform duration-180 motion-reduce:transition-none"
          :class="!expanded && '-rotate-90'"
      /></span>
    </Button>
    <Transition name="shell-flyout" @before-leave="hideLeavingMenu">
      <div
        v-if="collapsed && isOpen"
        :id="`menu-${group.id}`"
        ref="flyoutPanel"
        :aria-label="group.title"
        :inert="!isOpen"
        :aria-hidden="!isOpen || undefined"
        class="fixed z-40 w-52 rounded-[10px] border border-border bg-popover p-1.5 shadow-[0_6px_20px_-6px_#1c19171f] before:absolute before:inset-y-0 before:-left-3 before:w-3"
        :style="{ top: `${top}px`, left: `${left}px` }"
      >
        <!-- AI modified: the transparent bridge covers the gap so pointer travel does not dismiss the flyout. -->
        <p
          class="mx-1.5 mb-1.5 flex h-9 items-center border-b border-border/70 px-1.5 text-xs font-medium text-stone-500"
        >
          {{ group.title }}
        </p>
        <RouterLink
          v-for="page in pages"
          :key="page.name"
          :to="{ name: page.name }"
          :aria-current="route.name === page.name ? 'page' : undefined"
          class="my-0.5 flex h-10 items-center gap-2.5 rounded-lg px-3 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          :class="
            route.name === page.name
              ? 'bg-accent text-accent-foreground hover:bg-accent'
              : 'text-muted-foreground hover:bg-stone-200/50'
          "
          ><ShellIcon :name="page.meta.icon" class="size-4" /><span>{{ page.meta.title }}</span>
          <Check
            v-if="route.name === page.name"
            :size="14"
            class="ml-auto text-primary"
            aria-hidden="true"
          />
        </RouterLink>
      </div>
    </Transition>
    <!-- AI modified: grid rows animate the inline submenu without timers or measuring content height. -->
    <div
      class="shell-submenu grid"
      :data-open="!collapsed && expanded"
      :inert="collapsed || !expanded"
      :aria-hidden="collapsed || !expanded || undefined"
    >
      <div :id="`inline-menu-${group.id}`" ref="inlinePanel" class="min-h-0 overflow-hidden">
        <!-- AI modified: align child labels with the parent label after its 18px icon and 12px gap. -->
        <div class="shell-submenu-content relative my-0.5 pl-[30px]">
          <!-- AI modified: a short guide connects child routes without framing every menu row. -->
          <span
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-1 left-[21px] w-px bg-border/70"
          />
          <SidebarLink v-for="page in pages" :key="page.name" :page="page" nested />
        </div>
      </div>
    </div>
  </div>
</template>
