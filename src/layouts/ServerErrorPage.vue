<script setup lang="ts">
import { ServerCrash } from '@lucide/vue';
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
    class="mx-auto my-auto w-full max-w-md rounded-xl border bg-card p-5 text-center shadow-sm sm:p-8"
    role="alert"
  >
    <div
      class="mx-auto mb-3 grid size-10 place-items-center rounded-xl bg-muted sm:mb-4 sm:size-12"
    >
      <ServerCrash aria-hidden="true" class="size-6 text-muted-foreground" />
    </div>
    <Badge variant="outline">500</Badge>
    <h2 class="my-2 text-lg font-semibold">{{ t('nav.serverError') }}</h2>
    <p class="text-sm text-muted-foreground">{{ t('clientError.hint') }}</p>
    <div class="mt-4 flex justify-center gap-2 sm:mt-5">
      <Button
        type="button"
        class="h-11 md:h-9"
        @click="router.replace(safeReturnPath(route.query.retry, router))"
        >{{ t('common.retry') }}</Button
      >
      <Button variant="outline" as-child class="h-11 md:h-9"
        ><RouterLink to="/">{{ t('nav.backHome') }}</RouterLink></Button
      >
    </div>
  </section>
</template>
