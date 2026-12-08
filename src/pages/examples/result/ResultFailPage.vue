<script setup lang="ts">
import { CircleX } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { PageContainer } from '@/components/layout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
const { t } = useAppI18n();
</script>
<template>
  <PageContainer
    as="article"
    layout="content"
    class="max-w-4xl gap-6 rounded-xl border bg-card p-5 sm:p-8"
  >
    <header class="grid justify-items-center gap-3 py-4 text-center">
      <CircleX aria-hidden="true" class="size-12 text-destructive" />
      <h2 class="text-2xl font-semibold">{{ t('pages.result.fail') }}</h2>
      <p class="text-sm text-muted-foreground">{{ t('pages.result.failDescription') }}</p>
      <div class="mt-2 flex flex-wrap justify-center gap-2">
        <Button as-child
          ><RouterLink to="/components/forms">{{ t('pages.result.edit') }}</RouterLink></Button
        >
        <Button as-child variant="outline"
          ><RouterLink to="/">{{ t('nav.backHome') }}</RouterLink></Button
        >
      </div>
    </header>
    <Alert class="p-4">
      <AlertTitle>{{ t('pages.result.checks') }}</AlertTitle>
      <AlertDescription
        ><ul class="list-disc space-y-1 pl-5">
          <li>{{ t('pages.result.fields') }}</li>
          <li>{{ t('pages.result.access') }}</li>
        </ul></AlertDescription
      >
    </Alert>
  </PageContainer>
</template>
