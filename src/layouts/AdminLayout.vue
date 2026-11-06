<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router';
import { PanelLeftClose, PanelRightClose } from '@lucide/vue';
import { useEventListener } from '@vueuse/core';
import { useShellNavigation } from './use-shell-navigation';
import AppSidebar from './AppSidebar.vue';
import AppHeader from './AppHeader.vue';
import AppTabs from './AppTabs.vue';
import MenuSearch from './MenuSearch.vue';
import DisplayPreferences from './DisplayPreferences.vue';
const { currentPage, pageTitle, parentTitle, tabs, isClosing, closeTabs } = useShellNavigation();
// AI modified: display preferences survive account cleanup while account-owned tabs unmount.
const collapsed = defineModel<boolean>('collapsed', { default: false });
const sidebarWidth = computed(() => (collapsed.value ? 72 : 224));
const showTabs = defineModel<boolean>('showTabs', { default: true });
const isSearchOpen = shallowRef(false);
const isPreferencesOpen = shallowRef(false);
const content = useTemplateRef<HTMLElement>('content');
const route = useRoute();
// AI modified: a fixed-height grid keeps shell chrome stationary and preserves desktop width on narrow screens.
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
    !isPreferencesOpen.value
  ) {
    event.preventDefault();
    isSearchOpen.value = true;
  }
});
</script>
<template>
  <div
    class="shell-theme shell-frame relative grid h-dvh min-w-[1120px] bg-background text-foreground [font-family:-apple-system,BlinkMacSystemFont,'Segoe_UI','PingFang_SC','Microsoft_Yahei',sans-serif]"
    :style="{ gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` }"
  >
    <!-- AI modified: the seam control shares the animated grid column instead of running a separate position transition. -->
    <div class="relative min-h-0 min-w-0">
      <AppSidebar :collapsed="collapsed" />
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
    <div class="flex min-h-0 min-w-0 flex-col">
      <!-- AI modified: keep the content boundary when the tab strip is hidden. -->
      <AppHeader
        :class="!showTabs && 'border-b border-border'"
        :title="pageTitle"
        :parent="parentTitle"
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
      <main
        ref="content"
        class="min-h-0 flex-1 overflow-y-auto flex flex-col px-8 pt-7 pb-8 [scrollbar-width:thin]"
      >
        <div class="mb-3">
          <h1 class="text-lg font-semibold tracking-[-.3px]">{{ pageTitle }}</h1>
        </div>
        <RouterView />
      </main>
    </div>
    <MenuSearch v-model:open="isSearchOpen" />
    <DisplayPreferences
      v-model:open="isPreferencesOpen"
      v-model:collapsed="collapsed"
      v-model:show-tabs="showTabs"
    />
  </div>
</template>
