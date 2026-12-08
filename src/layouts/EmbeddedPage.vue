<script setup lang="ts">
import { computed, onScopeDispose } from 'vue';
import { useRoute } from 'vue-router';
import { PageContainer } from '@/components/layout';
import { useAppI18n } from '@/locales';
import license from '../../LICENSE?raw';
import { pageRoutes, trustedMenuUrl } from '@/router/page-meta';

const route = useRoute();
const { t } = useAppI18n();
const page = computed(() => pageRoutes.find((entry) => entry.name === route.name));
// AI modified: frames load only a destination declared by the application, including the bundled license.
const licenseUrl = URL.createObjectURL(new Blob([license], { type: 'text/plain;charset=utf-8' }));
onScopeDispose(() => URL.revokeObjectURL(licenseUrl));
const source = computed(() => {
  const frame = page.value?.meta.frame;
  if (!frame) return undefined;
  return 'url' in frame ? trustedMenuUrl(frame.url) : licenseUrl;
});
</script>
<template>
  <PageContainer layout="content">
    <iframe
      v-if="page && source"
      :src="source"
      :title="t(page.meta.titleKey)"
      sandbox=""
      referrerpolicy="no-referrer"
      class="min-h-80 w-full flex-1 rounded-md border bg-white"
    />
  </PageContainer>
</template>
