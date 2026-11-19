<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';

import { Toaster } from 'vue-sonner';
import { RouterView, useRoute } from 'vue-router';
import AdminLayout from './layouts/AdminLayout.vue';
import SessionStatus from './pages/auth/login/SessionStatus.vue';
import { useSession } from './auth/session';
import { useDisplayPreferences } from './layouts/use-display-preferences';
// AI modified: standalone entry pages share notifications without mounting admin navigation.
const route = useRoute();
const session = useSession();
const { collapsed, showTabs, canRememberPreferences, resetPreferences } = useDisplayPreferences();
const isGated = computed(() => !['authenticated', 'anonymous'].includes(session.status.value));
</script>
<template>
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
  <Toaster rich-colors />
</template>
