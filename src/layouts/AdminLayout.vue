<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef, useTemplateRef, watch } from 'vue';

import { Button } from '@/components/ui/button';

import { RouterView, useRoute } from 'vue-router';
import { PanelLeftClose, PanelRightClose } from '@lucide/vue';
import { useEventListener, useMediaQuery } from '@vueuse/core';
import { useShellNavigation } from './use-shell-navigation';
import AppSidebar from './AppSidebar.vue';
import AppHeader from './AppHeader.vue';
import AppTabs from './AppTabs.vue';
import MenuSearch from './MenuSearch.vue';
import DisplayPreferences from './DisplayPreferences.vue';
import MobileNavigation from './MobileNavigation.vue';
import type { MenuGroup } from '../router/routes';
defineProps<{ canRememberPreferences: boolean }>();
const emit = defineEmits<{ resetPreferences: [] }>();
const { currentPage, pageTitle, parentTitle, tabs, isClosing, closeTabs } = useShellNavigation();
// AI modified: display preferences survive account cleanup while account-owned tabs unmount.
const collapsed = defineModel<boolean>('collapsed', { default: false });
// AI modified: narrow screens use an overlay so navigation does not force the page beyond the viewport.
const isMobile = useMediaQuery('(max-width: 767px)');
const sidebarWidth = computed(() => (isMobile.value ? 0 : collapsed.value ? 72 : 224));
const isNavigationOpen = shallowRef(false);
watch(isMobile, () => {
  isNavigationOpen.value = false;
});
const showTabs = defineModel<boolean>('showTabs', { default: true });
const isSearchOpen = shallowRef(false);
const isPreferencesOpen = shallowRef(false);
const content = useTemplateRef<HTMLElement>('content');
const route = useRoute();
// AI modified: shell-owned groups survive drawer remounts and viewport changes within this session.
const expandedGroups = shallowRef<Record<MenuGroup, boolean>>({ components: true, system: true });
watch(
  () => route.fullPath,
  () => {
    const group = currentPage.value?.meta.group;
    if (group) expandedGroups.value = { ...expandedGroups.value, [group]: true };
  },
  { immediate: true },
);
// AI modified: skip repeated shell controls without changing the route hash or scrolling the page.
function focusContent() {
  content.value?.focus({ preventScroll: true });
}
// AI modified: keep shell chrome stationary while each page owns its scrolling area.
watch(
  () => route.path,
  () => {
    if (content.value) content.value.scrollTop = 0;
  },
);
useEventListener(document, 'keydown', (event) => {
  if (
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 'k' &&
    !isNavigationOpen.value &&
    !isPreferencesOpen.value
  ) {
    event.preventDefault();
    isSearchOpen.value = true;
  }
});
</script>
<template>
  <div
    class="shell-theme shell-frame relative grid h-dvh min-w-0 bg-background text-foreground [font-family:-apple-system,BlinkMacSystemFont,'Segoe_UI','PingFang_SC','Microsoft_Yahei',sans-serif]"
    :style="{ gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` }"
  >
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:text-sm focus:text-foreground focus:shadow-md focus:outline-2 focus:outline-ring"
      @click.prevent="focusContent"
      >跳到主内容</a
    >
    <!-- AI modified: the seam control shares the animated grid column instead of running a separate position transition. -->
    <div v-if="!isMobile" class="relative min-h-0 min-w-0">
      <AppSidebar v-model:expanded-groups="expandedGroups" :collapsed="collapsed" />
      <!-- AI modified: center the 28px seam control within the shared 56px brand/header row. -->
      <Button
        variant="ghost"
        size="icon"
        class="absolute top-3.5 right-0 z-20 size-7 translate-x-1/2 rounded-md border border-border bg-card text-muted-foreground shadow-none transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-card aria-expanded:text-muted-foreground"
        :aria-label="collapsed ? '展开侧栏' : '折叠侧栏'"
        :aria-expanded="!collapsed"
        aria-controls="app-sidebar"
        @click="collapsed = !collapsed"
        ><component :is="collapsed ? PanelRightClose : PanelLeftClose" aria-hidden="true"
      /></Button>
    </div>
    <div class="col-start-2 flex min-h-0 min-w-0 flex-col">
      <!-- AI modified: keep the content boundary when the tab strip is hidden. -->
      <AppHeader
        :class="!showTabs && 'border-b border-border'"
        :title="pageTitle"
        :parent="parentTitle"
        :is-navigation-open="isNavigationOpen"
        :is-modal-open="isSearchOpen || isPreferencesOpen || isNavigationOpen"
        @menu="isNavigationOpen = true"
        @search="isSearchOpen = true"
        @settings="isPreferencesOpen = true"
      />
      <AppTabs
        v-if="showTabs"
        :tabs="tabs"
        :active-name="currentPage?.name"
        :busy="isClosing"
        @close="closeTabs"
      />
      <!-- AI modified: name the content from the header instead of repeating the page title below the tabs. -->
      <main
        id="main-content"
        ref="content"
        tabindex="-1"
        aria-labelledby="shell-page-title"
        class="min-h-0 min-w-0 flex-1 overflow-auto flex flex-col p-[var(--shell-content-gutter)] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <!-- AI modified: replace the old page immediately and fade in the keyed content without delaying navigation. -->
        <RouterView v-slot="{ Component, route: pageRoute }">
          <div :key="pageRoute.path" class="shell-page flex min-w-0 flex-1 flex-col">
            <component :is="Component" />
          </div>
        </RouterView>
      </main>
    </div>
    <MobileNavigation
      v-model:open="isNavigationOpen"
      v-model:expanded-groups="expandedGroups"
      :is-mobile="isMobile"
    />
    <MenuSearch v-model:open="isSearchOpen" />
    <DisplayPreferences
      v-model:open="isPreferencesOpen"
      v-model:collapsed="collapsed"
      v-model:show-tabs="showTabs"
      :is-mobile="isMobile"
      :can-remember-preferences="canRememberPreferences"
      @reset="emit('resetPreferences')"
    />
  </div>
</template>
