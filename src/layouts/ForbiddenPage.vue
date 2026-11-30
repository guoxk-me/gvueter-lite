<script setup lang="ts">
import { ShieldAlert } from '@lucide/vue';
import { useRouter } from 'vue-router';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '../locales';

const { t } = useAppI18n();
const router = useRouter();
</script>

<template>
  <section
    :aria-label="t('nav.forbiddenRegion')"
    class="grid flex-1 grid-rows-[minmax(24px,1fr)_auto_minmax(48px,2fr)]"
  >
    <div class="row-start-2 flex flex-col items-center gap-3 px-4 text-center">
      <ShieldAlert :size="28" :stroke-width="1.35" class="text-destructive/80" aria-hidden="true" />
      <p class="text-sm font-medium text-foreground">{{ t('nav.forbiddenTitle') }}</p>
      <p class="max-w-sm text-[13px] leading-5 text-muted-foreground">
        {{ t('nav.forbiddenDescription') }}
      </p>
      <Button variant="outline" size="sm" class="mt-1" @click="router.push('/')">
        {{ t('nav.backHome') }}
      </Button>
    </div>
  </section>
</template>
