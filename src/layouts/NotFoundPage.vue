<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { Button } from '@/components/ui/button';

import { RouterLink } from 'vue-router';
import { FileQuestionMark } from '@lucide/vue';
import { useAppI18n } from '../locales';
const { t } = useAppI18n();
// AI modified: unknown URLs retain the shell without creating a persistent error tab.
</script>
<template>
  <!-- AI modified: share the empty canvas rhythm without imposing a tall card on short screens. -->
  <section
    :aria-label="t('nav.notFoundRegion')"
    class="grid flex-1 grid-rows-[minmax(24px,1fr)_auto_minmax(48px,2fr)]"
  >
    <div class="row-start-2 flex flex-col items-center gap-3 px-4 text-center">
      <FileQuestionMark
        :size="28"
        :stroke-width="1.25"
        class="text-muted-foreground/70"
        aria-hidden="true"
      />
      <p class="max-w-xs text-[13px] leading-5 text-muted-foreground">
        {{ t('nav.notFoundDescription') }}
      </p>
      <Button as-child class="mt-1 h-11 md:h-9"
        ><RouterLink to="/">{{ t('nav.backHome') }}</RouterLink></Button
      >
    </div>
  </section>
</template>
