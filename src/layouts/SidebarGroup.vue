<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';

import { Button } from '@/components/ui/button';

import { ChevronDown } from '@lucide/vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { useRoute } from 'vue-router';
import {
  menuAncestors,
  type ExpandedMenuGroups,
  type MenuGroup,
  type MenuBranch,
  type MenuBadge,
} from '../router/page-meta';
import { useAppI18n } from '../locales';
import ShellIcon from './ShellIcon.vue';
import SidebarMenuList from './SidebarMenuList.vue';
const props = defineProps<{
  group: MenuBranch;
  badges: Readonly<Record<MenuBadge, number>>;
  collapsed: boolean;
}>();
const { t } = useAppI18n();
const expandedGroups = defineModel<ExpandedMenuGroups>('expandedGroups', { required: true });
const expanded = computed({
  get: () => !!expandedGroups.value[props.group.id],
  set: (open: boolean) => {
    expandedGroups.value = { ...expandedGroups.value, [props.group.id]: open };
  },
});
const title = computed(() => t('nav.groups.' + props.group.id));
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
const activeGroups = computed(() => menuAncestors(route.meta.group as MenuGroup | undefined));
const hasCurrent = computed(() => activeGroups.value.includes(props.group.id));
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
  panel.value?.querySelector<HTMLElement>('a, button')?.focus();
}
// AI modified: Left returns one level, including from an inline group or the top flyout.
function leaveSubmenu() {
  trigger.value?.focus();
  if (props.collapsed) close();
  else expanded.value = false;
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
const navigation = computed(() => branch.value?.closest('nav'));
// AI modified: focus can scroll the rail during collapse. Keep its visible keyboard destination reachable.
useEventListener(navigation, 'scroll', () => {
  if (!props.collapsed || !isOpen.value) return;
  const bounds = trigger.value?.getBoundingClientRect();
  const viewport = navigation.value?.getBoundingClientRect();
  if (
    branch.value?.contains(document.activeElement) &&
    bounds &&
    viewport &&
    bounds.bottom > viewport.top &&
    bounds.top < viewport.bottom
  )
    void open();
  else close();
});
useEventListener(window, 'resize', close);
// AI modified: keep an open flyout anchored while the sidebar column is animating.
useResizeObserver([branch, flyoutPanel], () => {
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
      :aria-label="title"
      :aria-expanded="isOpen"
      :aria-controls="collapsed ? `menu-${group.id}` : `inline-menu-${group.id}`"
      class="shell-menu-row h-auto justify-start border-0 relative overflow-hidden whitespace-nowrap flex items-center gap-3 rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      :class="[
        'border-transparent',
        collapsed && (hasCurrent || isOpen)
          ? 'bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground'
          : hasCurrent
            ? 'text-accent-foreground hover:bg-foreground/[0.04]'
            : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground',
      ]"
      @focus="open"
      @click="collapsed ? open() : (expanded = !expanded)"
      @keydown.right.prevent="enterSubmenu"
      @keydown.down.prevent="enterSubmenu"
    >
      <ShellIcon
        :name="group.icon"
        class="size-[18px]"
        :class="hasCurrent ? 'text-accent-foreground' : 'text-muted-foreground'"
      />
      <span :aria-hidden="collapsed" class="shell-menu-label flex min-w-0 flex-1 items-center"
        ><span>{{ title }}</span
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
        @keydown.left.stop.prevent="leaveSubmenu"
        :aria-label="title"
        :inert="!isOpen"
        :aria-hidden="!isOpen || undefined"
        class="fixed z-40 w-56 rounded-xl border border-border/60 bg-popover p-1.5 shadow-[var(--shell-shadow-popover)] before:absolute before:inset-y-0 before:-left-3 before:w-3"
        :style="{ top: `${top}px`, left: `${left}px` }"
      >
        <!-- AI modified: the transparent bridge covers the gap so pointer travel does not dismiss the flyout. -->
        <p
          class="mx-1.5 mb-1 flex h-8 items-center px-1.5 text-xs font-medium text-muted-foreground"
        >
          {{ title }}
        </p>
        <div class="max-h-[calc(100dvh-5rem)] overflow-y-auto">
          <SidebarMenuList
            :group="group"
            :active-groups="activeGroups"
            v-model:expanded-groups="expandedGroups"
            :badges="badges"
            flyout
          />
        </div>
      </div>
    </Transition>
    <!-- AI modified: grid rows animate the inline submenu without timers or measuring content height. -->
    <div
      class="shell-submenu grid"
      :data-open="!collapsed && expanded"
      :inert="collapsed || !expanded"
      :aria-hidden="collapsed || !expanded || undefined"
    >
      <div
        :id="`inline-menu-${group.id}`"
        ref="inlinePanel"
        class="min-h-0 overflow-hidden"
        @keydown.left.stop.prevent="leaveSubmenu"
      >
        <!-- AI modified: align child labels with the parent label using clean indentation without a hard vertical line. -->
        <div class="shell-submenu-content relative my-0.5 pl-[30px]">
          <SidebarMenuList
            :group="group"
            :active-groups="activeGroups"
            v-model:expanded-groups="expandedGroups"
            :badges="badges"
          />
        </div>
      </div>
    </div>
  </div>
</template>
