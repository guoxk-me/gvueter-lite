<script setup lang="ts">
import { Check, CircleCheckBig } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { PageContainer } from '@/components/layout';
import { Descriptions, DescriptionItem } from '@/components/descriptions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

const { t } = useAppI18n();
// AI modified: the receipt and its detail link refer to the same example purchase order.
const steps = ['submit', 'department', 'finance', 'archive'] as const;
</script>
<template>
  <PageContainer
    as="article"
    layout="content"
    class="max-w-4xl gap-6 rounded-xl border bg-card p-5 sm:p-8"
  >
    <header class="grid justify-items-center gap-3 py-4 text-center">
      <CircleCheckBig aria-hidden="true" class="size-12 text-emerald-600 dark:text-emerald-400" />
      <h2 class="text-2xl font-semibold">{{ t('pages.result.success') }}</h2>
      <p class="text-sm text-muted-foreground">{{ t('pages.result.successDescription') }}</p>
      <div class="mt-2 flex flex-wrap justify-center gap-2">
        <Button as-child
          ><RouterLink to="/components/detail">{{ t('pages.result.detail') }}</RouterLink></Button
        >
        <Button as-child variant="outline"
          ><RouterLink to="/components/tables">{{ t('pages.result.list') }}</RouterLink></Button
        >
        <Button as-child variant="ghost"
          ><RouterLink to="/">{{ t('nav.backHome') }}</RouterLink></Button
        >
      </div>
    </header>
    <Descriptions bordered>
      <DescriptionItem :label="t('pages.components.detail.number')" value="PO-2026-0418" />
      <DescriptionItem :label="t('pages.components.detail.requester')" value="Alex Chen" />
      <DescriptionItem :label="t('pages.result.effective')" value="2026-04-18" />
      <DescriptionItem :label="t('pages.components.detail.status')"
        ><Badge variant="secondary">{{ t('pages.result.archived') }}</Badge></DescriptionItem
      >
    </Descriptions>
    <section>
      <h3 class="mb-3 font-semibold">{{ t('pages.result.progress') }}</h3>
      <ol class="grid gap-3 sm:grid-cols-4">
        <li v-for="step in steps" :key="step" class="flex items-center gap-2 text-sm">
          <Check aria-hidden="true" class="size-4 text-emerald-600 dark:text-emerald-400" />{{
            t('pages.result.' + step)
          }}
        </li>
      </ol>
    </section>
  </PageContainer>
</template>
