<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { userRequestKey, type UserRequest } from '@/features/ai/user-workspace';
import {
  computed,
  provide,
  defineComponent,
  defineAsyncComponent,
  h,
  nextTick,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue';

import { providePageTab, provideTabLifecycle } from '@/composables/use-tab-lifecycle';
import { toast } from 'vue-sonner';
import ErrorBoundary from '@/components/error/ErrorBoundary.vue';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import { pageRoutes } from '../router/page-meta';
import { Button } from '@/components/ui/button';

import { RouterView, useRoute } from 'vue-router';
import { PanelLeftClose, PanelRightClose, Shrink } from '@lucide/vue';
import { useEventListener, useMediaQuery } from '@vueuse/core';
import { useSession } from '../auth/session';
import { useShellNavigation } from './use-shell-navigation';
import { useAppI18n } from '../locales';
import WorkspaceStatus from './WorkspaceStatus.vue';
import RouteProgressBar from './RouteProgressBar.vue';
import AppSidebar from './AppSidebar.vue';
import AppHeader from './AppHeader.vue';
import AppTabs from './AppTabs.vue';
import MenuSearch from './MenuSearch.vue';
import DisplayPreferences from './DisplayPreferences.vue';
import MobileNavigation from './MobileNavigation.vue';
import { menuAncestors, type ExpandedMenuGroups, type MenuGroup } from '../router/page-meta';
const props = defineProps<{ canRememberPreferences: boolean }>();
const emit = defineEmits<{ resetPreferences: [] }>();
const { t } = useAppI18n();
const session = useSession();
// AI modified: reset the in-memory handoff with this authenticated workspace.
if (__AI_ENABLED__) provide(userRequestKey, shallowRef<UserRequest>());
// AI modified: exclude the gateway and assistant sheet from builds with AI disabled.
const AiWorkspace = __AI_ENABLED__
  ? defineAsyncComponent(() => import('./AiWorkspace.vue'))
  : undefined;
const aiWorkspace = useTemplateRef<InstanceType<NonNullable<typeof AiWorkspace>>>('aiWorkspace');
const aiContext = computed(() =>
  AiWorkspace && session.can({ action: 'read', subject: 'Ai' })
    ? session.identity.value?.context
    : undefined,
);
const confirmation = useTemplateRef('discardConfirmation');
const {
  titles: recordTitles,
  dirtyTabs,
  discardBlockReason,
  modalTabs,
  refreshableTabs,
  reloadWorkspace,
  refreshPage,
} = provideTabLifecycle();
async function confirmDiscard(names: string[]) {
  const blocked = discardBlockReason(names);
  if (blocked) {
    toast.info(blocked);
    return false;
  }
  const titles = names
    .flatMap((name) => {
      const tab = tabs.value.find((entry) => entry.name === name);
      return tab ? [tab.title] : [];
    })
    .join(t('nav.tabs.separator'));
  return (
    !!(await confirmation.value?.ask(t('nav.tabs.discard', { titles }))) &&
    !discardBlockReason(names)
  );
}
const {
  moveTab,
  activeTabId,
  currentPage,
  pageTitle,
  parentGroups,
  tabs,
  isClosing,
  closeTabs,
  togglePinTab,
  owner,
} = useShellNavigation(dirtyTabs, modalTabs, confirmDiscard, recordTitles);
// AI modified: stable component names let KeepAlive evict exactly the closed or revoked page.
function pageWrapper(name: string) {
  return defineComponent({
    name: 'PageTab-' + name,
    setup(_, { slots }) {
      providePageTab(name);
      return () =>
        h('div', { class: 'shell-page flex min-h-0 min-w-0 flex-1 flex-col' }, [
          h(ErrorBoundary, {}, slots),
        ]);
    },
  });
}
const pages = new Map<string, ReturnType<typeof pageWrapper>>();
function wrapper(name: string) {
  let component = pages.get(name);
  if (!component) pages.set(name, (component = pageWrapper(name)));
  return component;
}
const exceptionPage = pageWrapper('exception');
const cachedNames = computed(() =>
  tabs.value
    .filter(
      (tab) =>
        !modalTabs.value.has(tab.name) &&
        pageRoutes.some((page) => page.name === (tab.routeName ?? tab.name) && page.meta.keepAlive),
    )
    .map((tab) => 'PageTab-' + tab.name),
);
watch(tabs, (opened) => {
  for (const key of pages.keys()) if (!opened.some((tab) => tab.name === key)) pages.delete(key);
});
// AI modified: display preferences survive account cleanup while account-owned tabs unmount.
const collapsed = defineModel<boolean>('collapsed', { default: false });
// AI modified: narrow screens use an overlay so navigation does not force the page beyond the viewport.
const isMobile = useMediaQuery('(max-width: 767px)');
const isContentFullscreen = shallowRef(false);
const header = useTemplateRef<InstanceType<typeof AppHeader>>('header');
const sidebarWidth = computed(() =>
  isMobile.value || isContentFullscreen.value ? 0 : collapsed.value ? 72 : 224,
);
const isNavigationOpen = shallowRef(false);
watch(isMobile, () => {
  isNavigationOpen.value = false;
});
const showTabs = defineModel<boolean>('showTabs', { default: true });
const isSearchOpen = shallowRef(false);
const searchGroup = shallowRef<MenuGroup>();
function openSearch(group?: MenuGroup) {
  searchGroup.value = group;
  isSearchOpen.value = true;
}
const isPreferencesOpen = shallowRef(false);
const content = useTemplateRef<HTMLElement>('content');
const route = useRoute();
async function confirmRefresh(isCurrentRelease: () => boolean) {
  if ((!dirtyTabs.value.size || (await confirmDiscard([...dirtyTabs.value]))) && isCurrentRelease())
    reloadWorkspace();
}
async function setContentFullscreen(enabled: boolean) {
  isContentFullscreen.value = enabled;
  await nextTick();
  document
    .querySelector<HTMLElement>(enabled ? '[data-exit-maximized]' : '[data-content-maximize]')
    ?.focus();
}
// AI modified: shell-owned groups survive drawer remounts and viewport changes within this session.
const expandedGroups = shallowRef<ExpandedMenuGroups>({ system: true });
watch(
  () => route.fullPath,
  () => {
    const group = currentPage.value?.meta.group;
    const open = { ...expandedGroups.value };
    for (const ancestor of menuAncestors(group)) open[ancestor] = true;
    expandedGroups.value = open;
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
    event.key === 'Escape' &&
    isContentFullscreen.value &&
    !event.defaultPrevented &&
    !document.querySelector(
      '[role="dialog"]:not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"]), [role="menu"]:not([data-state="closed"]), [role="listbox"][data-state="open"]',
    )
  ) {
    void setContentFullscreen(false);
    return;
  }
  const isAiShortcut =
    event.key.toLowerCase() === 'j' &&
    aiWorkspace.value?.activity &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    !event.isComposing &&
    !event.defaultPrevented;
  if (
    (event.metaKey || event.ctrlKey) &&
    (event.key.toLowerCase() === 'k' || isAiShortcut) &&
    !isNavigationOpen.value &&
    !isPreferencesOpen.value &&
    // AI modified: open editors and confirmation dialogs own their keyboard shortcuts.
    !modalTabs.value.size &&
    !document.querySelector(
      '[role="dialog"]:not([data-slot="popover-content"]):not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"])',
    )
  ) {
    event.preventDefault();
    if (isAiShortcut) aiWorkspace.value?.toggle();
    else openSearch();
  }
});
</script>
<template>
  <div
    class="shell-theme shell-frame relative grid h-dvh min-w-0 bg-background text-foreground"
    :data-resizing="aiWorkspace?.isResizing"
    :style="{
      '--shell-sidebar-width': sidebarWidth + 'px',
      '--shell-assistant-width': (aiWorkspace?.columnWidth ?? 0) + 'px',
    }"
  >
    <RouteProgressBar />
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:text-sm focus:text-foreground focus:shadow-md focus:outline-2 focus:outline-ring"
      @click.prevent="focusContent"
      >{{ t('nav.skipToMain') }}</a
    >
    <!-- AI modified: the seam control shares the animated grid column instead of running a separate position transition. -->
    <div v-if="!isMobile" v-show="!isContentFullscreen" class="relative min-h-0 min-w-0">
      <AppSidebar
        :ai-activity="aiWorkspace?.activity"
        @assistant="aiWorkspace?.open()"
        v-model:expanded-groups="expandedGroups"
        :collapsed="collapsed"
        :is-modal-open="isSearchOpen || isPreferencesOpen || isNavigationOpen"
      />
      <!-- AI modified: center the 28px seam control within the shared 56px brand/header row. -->
      <Button
        variant="ghost"
        size="icon"
        class="absolute top-5 right-0 z-20 size-7 translate-x-1/2 rounded-lg border-0 bg-card text-muted-foreground shadow-[var(--shell-shadow-seam)] transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-card aria-expanded:text-muted-foreground dark:border dark:border-border/70"
        :aria-label="collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')"
        :aria-expanded="!collapsed"
        aria-controls="app-sidebar"
        @click="collapsed = !collapsed"
        ><component :is="collapsed ? PanelRightClose : PanelLeftClose" aria-hidden="true"
      /></Button>
    </div>
    <!-- AI modified: Scheme A Soft Inset Workspace wraps the right column in a floating rounded card on desktop. -->
    <div
      class="col-start-2 flex min-h-0 min-w-0 flex-col"
      :class="!isContentFullscreen && 'md:py-2 md:pr-2.5'"
    >
      <div
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card"
        :class="
          !isContentFullscreen &&
          'md:rounded-2xl md:shadow-[var(--shell-shadow-card)] md:dark:border md:dark:border-border/70'
        "
      >
        <!-- AI modified: keep the content boundary when the tab strip is hidden. -->
        <WorkspaceStatus :active="true" :confirm-refresh="confirmRefresh" />
        <AppHeader
          ref="header"
          v-show="!isContentFullscreen"
          :class="!showTabs && 'border-b border-border/60'"
          :title="pageTitle"
          :parents="parentGroups"
          :parent-page="pageRoutes.find((page) => page.name === currentPage?.meta.parentPage)"
          :show-maximize="!showTabs"
          :ai-activity="aiWorkspace?.activity"
          @assistant="aiWorkspace?.open()"
          @maximize="setContentFullscreen(true)"
          :is-navigation-open="isNavigationOpen"
          @menu="isNavigationOpen = true"
          @search="openSearch"
          @settings="isPreferencesOpen = true"
        />
        <AppTabs
          v-if="showTabs"
          v-show="!isContentFullscreen"
          :tabs="tabs"
          :active-name="activeTabId"
          @move="moveTab"
          :busy="isClosing"
          :dirty-tabs="dirtyTabs"
          :refreshable-tabs="refreshableTabs"
          @refresh="refreshPage"
          @toggle-pin="togglePinTab"
          @maximize="setContentFullscreen(true)"
          @close="closeTabs"
        />
        <div
          v-if="isContentFullscreen"
          class="flex shrink-0 items-center justify-end border-b border-border/60 bg-card px-3 py-1.5"
        >
          <Button
            data-exit-maximized
            size="icon"
            variant="outline"
            class="size-10 bg-card md:size-8"
            :aria-label="t('shell.tools.restore')"
            :title="t('shell.tools.restore')"
            @click="setContentFullscreen(false)"
            ><Shrink class="size-4" aria-hidden="true"
          /></Button>
        </div>
        <!-- AI modified: name the content from the header instead of repeating the page title below the tabs. -->
        <main
          id="main-content"
          ref="content"
          tabindex="-1"
          aria-labelledby="shell-page-title"
          class="min-h-0 min-w-0 flex-1 overflow-auto flex flex-col bg-card p-[var(--shell-content-gutter)] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <!-- AI modified: replace the old page immediately and fade in the keyed content without delaying navigation. -->
          <RouterView v-slot="{ Component, route: pageRoute }">
            <KeepAlive :include="cachedNames">
              <component
                :is="currentPage ? wrapper(activeTabId) : exceptionPage"
                :key="currentPage ? activeTabId : pageRoute.path"
                v-if="session.can(currentPage?.meta.permission)"
              >
                <component :is="Component" />
              </component>
            </KeepAlive>
          </RouterView>
        </main>
      </div>
    </div>
    <MobileNavigation
      :ai-activity="aiWorkspace?.activity"
      @assistant="aiWorkspace?.open()"
      v-model:open="isNavigationOpen"
      v-model:expanded-groups="expandedGroups"
      :is-mobile="isMobile"
      :is-modal-open="isSearchOpen || isPreferencesOpen"
    />
    <DiscardDialog ref="discardConfirmation" />
    <AiWorkspace
      v-if="AiWorkspace && aiContext"
      ref="aiWorkspace"
      :sidebar-width="sidebarWidth"
      :key="aiContext"
      :context="aiContext"
      :owner="owner"
    />
    <MenuSearch
      :show-ai="!!aiWorkspace?.activity"
      @assistant="aiWorkspace?.open()"
      :group="searchGroup"
      v-model:open="isSearchOpen"
      :owner="owner"
      :fullscreen="header?.isFullscreen ?? false"
      :can-fullscreen="header?.canFullscreen ?? false"
      @fullscreen="header?.toggleFullscreen()"
      @settings="isPreferencesOpen = true"
    />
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
