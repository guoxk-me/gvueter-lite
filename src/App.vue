<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, inject, provide } from 'vue';

import { Toaster } from 'vue-sonner';
import { RouterView, useRoute } from 'vue-router';
import ErrorBoundary from './components/error/ErrorBoundary.vue';
import AdminLayout from './layouts/AdminLayout.vue';
import SessionStatus from './pages/auth/login/SessionStatus.vue';
import { useSession } from './auth/session';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from './composables/use-display-preferences';
// AI modified: standalone entry pages share notifications and preferences without mounting admin navigation.
const route = useRoute();
const session = useSession();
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
    <AdminLayout
      v-else-if="session.status.value === 'authenticated'"
      :key="session.account.value?.authContext"
      v-model:collapsed="collapsed"
      v-model:show-tabs="showTabs"
      :can-remember-preferences="canRememberPreferences"
      @reset-preferences="resetPreferences"
    />
  </ErrorBoundary>
  <Toaster rich-colors :theme="resolvedColorMode" />
</template>
