<script setup lang="ts">
import { Toaster } from 'vue-sonner';
import { RouterView, useRoute } from 'vue-router';
import AdminLayout from './layouts/AdminLayout.vue';
import SessionStatus from './pages/auth/login/SessionStatus.vue';
import { useSession } from './auth/session';
// AI modified: standalone entry pages share notifications without mounting admin navigation.
const route = useRoute();
const session = useSession();
const collapsed = shallowRef(false);
const showTabs = shallowRef(true);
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
  />
  <Toaster rich-colors />
</template>
