<script setup lang="ts">
import { FileQuestionMark } from '@lucide/vue';
import { RouterLink, useRouter } from 'vue-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
const { t } = useAppI18n();
const router = useRouter();
</script>
<template>
  <section
    :aria-label="t('nav.notFoundRegion')"
    class="mx-auto my-auto w-full max-w-md rounded-xl border bg-card p-3 text-center sm:p-8 shadow-sm"
  >
    <div class="mx-auto mb-2 grid size-9 sm:mb-4 sm:size-12 place-items-center rounded-xl bg-muted">
      <FileQuestionMark aria-hidden="true" class="size-6 text-muted-foreground" />
    </div>
    <Badge variant="outline">404</Badge>
    <h2 class="my-2 text-lg font-semibold">{{ t('nav.notFound') }}</h2>
    <p class="text-sm text-muted-foreground">{{ t('nav.notFoundDescription') }}</p>
    <div class="mt-3 flex justify-center sm:mt-5 gap-2">
      <Button
        v-if="router.options.history.state.back"
        class="h-11 md:h-9"
        variant="outline"
        @click="router.back()"
        >{{ t('nav.back') }}</Button
      ><Button as-child class="h-11 md:h-9"
        ><RouterLink to="/">{{ t('nav.backHome') }}</RouterLink></Button
      >
    </div>
  </section>
</template>
