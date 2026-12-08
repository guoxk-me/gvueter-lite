<script setup lang="ts">
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { safeReturnPath } from '@/router/session-navigation';
import { useAppI18n } from '@/locales';
const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
</script>
<template>
  <section
    class="m-auto grid max-w-md justify-items-center gap-4 rounded-xl border p-8 text-center"
    role="alert"
  >
    <Badge variant="outline">500</Badge>
    <h2>{{ t('nav.serverError') }}</h2>
    <div class="flex gap-2">
      <Button @click="router.replace(safeReturnPath(route.query.retry, router))">{{
        t('common.retry')
      }}</Button>
      <Button variant="outline" as-child
        ><RouterLink to="/">{{ t('nav.backHome') }}</RouterLink></Button
      >
    </div>
  </section>
</template>
