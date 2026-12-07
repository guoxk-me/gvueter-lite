<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef } from 'vue';

import { TooltipProvider } from '@/components/ui/tooltip';

// AI modified: keep the brand aligned with the header while leaving the logo and menu area visually continuous.
import { RouterLink } from 'vue-router';
import { appBrand } from '../config/brand';
import { menuGroups, pageRoutes, type MenuGroup } from '../router/page-meta';
import { useAppI18n } from '../locales';
import { useSession } from '../auth/session';
import SidebarLink from './SidebarLink.vue';
import SidebarGroup from './SidebarGroup.vue';
import HeaderAccount from './HeaderAccount.vue';
defineProps<{ collapsed: boolean; isModalOpen?: boolean }>();
// AI modified: emit group changes to the persistent shell instead of resetting on each mount.
const expandedGroups = defineModel<Record<MenuGroup, boolean>>('expandedGroups', {
  required: true,
});
const { t } = useAppI18n();
const session = useSession();
const flyout = shallowRef<MenuGroup | null>(null);
const rootPages = computed(() =>
  pageRoutes.filter(
    (page) => !page.meta.group && !page.meta.hiddenInSidebar && session.can(page.meta.permission),
  ),
);
const groups = computed(() =>
  menuGroups
    .map((group) => ({
      ...group,
      title: t(group.titleKey),
      pages: pageRoutes.filter(
        (page) =>
          page.meta.group === group.id &&
          !page.meta.hiddenInSidebar &&
          session.can(page.meta.permission),
      ),
    }))
    .filter((group) => group.pages.length > 0),
);
</script>
<template>
  <!-- AI modified: shared shadcn-vue controls preserve the shell interaction contract. -->
  <aside
    id="app-sidebar"
    :data-collapsed="collapsed"
    :aria-label="t('nav.sidebarLabel')"
    class="min-w-0 flex h-full flex-col bg-sidebar text-muted-foreground"
  >
    <RouterLink
      to="/"
      :aria-label="t('nav.brandHomeLabel', { brand: `${appBrand.name} ${appBrand.edition}` })"
      class="flex h-14 shrink-0 items-center gap-2.5 overflow-hidden whitespace-nowrap px-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <!-- AI modified: keep the mark anchored during collapse; only the wordmark fades away. -->
      <img :src="appBrand.logoUrl" alt="" width="32" height="32" class="size-8 shrink-0" />
      <div class="relative flex min-w-0 items-center">
        <span :aria-hidden="collapsed" class="shell-menu-label flex items-baseline gap-1.5">
          <span class="text-[18px] font-semibold tracking-[-.6px] text-foreground">{{
            appBrand.name
          }}</span>
          <span class="text-[11px] font-normal text-muted-foreground">{{ appBrand.edition }}</span>
        </span>
      </div>
    </RouterLink>
    <!-- AI modified: reduce the logo-to-menu gap now that the brand row has no divider. -->
    <TooltipProvider :delay-duration="350" ignore-non-keyboard-focus>
      <nav
        :aria-label="t('nav.mainNavLabel')"
        class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pt-3 pb-4 [scrollbar-width:thin]"
        @scroll="flyout = null"
      >
        <!-- AI modified: keep section labels mounted so their space can collapse continuously. -->
        <div class="shell-section" :aria-hidden="collapsed">
          <div class="min-h-0 overflow-hidden">
            <p class="shell-menu-label px-3 text-xs tracking-wide text-muted-foreground">
              {{ t('nav.workspace') }}
            </p>
          </div>
        </div>
        <SidebarLink
          v-for="page in rootPages"
          :key="page.name"
          :page="page"
          :collapsed="collapsed"
        />
        <div class="shell-section shell-section--group" :aria-hidden="collapsed">
          <div class="min-h-0 overflow-hidden">
            <p class="shell-menu-label px-3 text-xs tracking-wide text-muted-foreground">
              {{ t('nav.examplesAndAdmin') }}
            </p>
          </div>
        </div>
        <div>
          <SidebarGroup
            v-for="group in groups"
            :key="group.id"
            :expanded="expandedGroups[group.id]"
            @update:expanded="expandedGroups = { ...expandedGroups, [group.id]: $event }"
            v-model:flyout="flyout"
            :group="group"
            :pages="group.pages"
            :collapsed="collapsed"
          />
        </div>
      </nav>
    </TooltipProvider>
    <!-- AI modified: interactive account menu lives exclusively in the bottom-left sidebar footer. -->
    <div class="mt-auto shrink-0 px-3 pb-3 pt-1">
      <HeaderAccount :is-modal-open="Boolean(isModalOpen)" :collapsed="collapsed" />
    </div>
  </aside>
</template>
