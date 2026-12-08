<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, defineAsyncComponent, inject, provide, useTemplateRef } from 'vue';

import { Toaster, toast } from 'vue-sonner';
import { useIntervalFn, useNow } from '@vueuse/core';
import { appBrand } from './config/brand';
import { useSiteBrand } from './layouts/use-site-brand';
import { AppWatermark } from './components/watermark';
import { useOverlayFocus } from './layouts/use-overlay-focus';
import { screenLockKey } from './layouts/use-screen-lock';
import { useAppI18n } from './locales';
import { RouterView, useRoute } from 'vue-router';
import ErrorBoundary from './components/error/ErrorBoundary.vue';
import SessionStatus from './pages/auth/login/SessionStatus.vue';
import { useSession } from './auth/session';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from './composables/use-display-preferences';
// AI modified: standalone entry pages share notifications and preferences without mounting admin navigation.
const AdminLayout = defineAsyncComponent(() => import('./layouts/AdminLayout.vue'));
const ScreenLockOverlay = defineAsyncComponent(() => import('./layouts/ScreenLockOverlay.vue'));
const workspace = useTemplateRef('workspace');
const route = useRoute();
const session = useSession();
const props = defineProps<{ hasPublicSettings?: boolean }>();
useSiteBrand(
  !!props.hasPublicSettings,
  computed(() => session.identity.value?.context ?? ''),
);
const { t, locale } = useAppI18n();
const context = computed(() => session.account.value?.authContext);
const { locked, lock, unlock } = inject(screenLockKey)!;
const restoreWorkspaceFocus = useOverlayFocus(locked, '#main-content');
function lockScreen() {
  if (!lock()) toast.error(t('shell.screenLock.storageFailed'));
}
const today = useNow({ scheduler: (update) => useIntervalFn(update, 60_000) });
const watermarkDate = computed(() => today.value.toLocaleDateString(locale.value));
const watermarkLines = computed(() => {
  const user = session.account.value?.user;
  return user
    ? [user.displayName + ' (' + user.username + ')', appBrand.watermarkText, watermarkDate.value]
    : [];
});
const preferences = inject(displayPreferencesKeySymbol) ?? createDisplayPreferences();
provide(displayPreferencesKeySymbol, preferences);
const { collapsed, showTabs, resolvedColorMode, canRememberPreferences, resetPreferences } =
  preferences;
const isGated = computed(() => !['authenticated', 'anonymous'].includes(session.status.value));
</script>
<template>
  <ErrorBoundary :reset-key="route.path">
    <SessionStatus v-if="isGated" />
    <RouterView v-else-if="route.meta.layout === 'standalone'" />
    <template v-else-if="session.status.value === 'authenticated' && context">
      <div
        :data-workspace-locked="locked || undefined"
        :class="{ 'print:hidden': locked }"
        :inert="locked"
        :aria-hidden="locked || undefined"
      >
        <AdminLayout
          ref="workspace"
          :locked="locked"
          @lock="lockScreen"
          :key="session.account.value?.authContext"
          v-model:collapsed="collapsed"
          v-model:show-tabs="showTabs"
          :can-remember-preferences="canRememberPreferences"
          @reset-preferences="resetPreferences"
        />
      </div>
      <AppWatermark :enabled="appBrand.watermarkEnabled && !locked" :lines="watermarkLines" />
      <ScreenLockOverlay
        v-if="locked"
        :key="context"
        :context="context"
        :unlock="unlock"
        :exit-blocked="workspace?.isExitBlocked"
        @close="restoreWorkspaceFocus"
      />
    </template>
  </ErrorBoundary>
  <Toaster rich-colors :theme="resolvedColorMode" />
</template>
