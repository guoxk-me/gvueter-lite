<script setup lang="ts">
import { nextTick } from 'vue';
import { ChevronDown } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
import type { ExpandedMenuGroups, MenuBadge, MenuBranch, MenuGroup } from '@/router/page-meta';
import SidebarLink from './SidebarLink.vue';

const props = defineProps<{
  group: MenuBranch;
  badges: Readonly<Record<MenuBadge, number>>;
  flyout?: boolean;
}>();
const expandedGroups = defineModel<ExpandedMenuGroups>('expandedGroups', { required: true });
const { t } = useAppI18n();
const panelId = (id: MenuGroup) => (props.flyout ? 'flyout-group-' : 'sidebar-group-') + id;
function setExpanded(id: MenuGroup, open: boolean) {
  expandedGroups.value = { ...expandedGroups.value, [id]: open };
}
// AI modified: the same recursive disclosure list works inside the mobile sheet and desktop flyout.
async function enter(id: MenuGroup) {
  setExpanded(id, true);
  await nextTick();
  document.getElementById(panelId(id))?.querySelector<HTMLElement>('a, button')?.focus();
}
function leave(event: KeyboardEvent, id: MenuGroup) {
  event.stopPropagation();
  event.preventDefault();
  document.getElementById(panelId(id) + '-trigger')?.focus();
  setExpanded(id, false);
}
</script>
<template>
  <SidebarLink
    v-for="page in group.pages"
    :key="page.name"
    :page="page"
    :badges="badges"
    nested
    :flyout="flyout"
  />
  <div v-for="child in group.children" :key="child.id">
    <Button
      :id="panelId(child.id) + '-trigger'"
      variant="ghost"
      type="button"
      class="my-0.5 min-h-9 h-auto w-full justify-between gap-1 px-3 py-2 text-[13px]"
      :aria-expanded="!!expandedGroups[child.id]"
      :aria-controls="panelId(child.id)"
      @keydown.right.prevent="enter(child.id)"
      @keydown.down.prevent="enter(child.id)"
      @click="setExpanded(child.id, !expandedGroups[child.id])"
    >
      {{ t('nav.groups.' + child.id)
      }}<ChevronDown class="size-3 shrink-0" :class="!expandedGroups[child.id] && '-rotate-90'" />
    </Button>
    <div
      :id="panelId(child.id)"
      v-show="expandedGroups[child.id]"
      class="ml-3 border-l pl-1"
      @keydown.left="leave($event, child.id)"
    >
      <SidebarMenuList
        :group="child"
        :badges="badges"
        :flyout="flyout"
        v-model:expanded-groups="expandedGroups"
      />
    </div>
  </div>
</template>
