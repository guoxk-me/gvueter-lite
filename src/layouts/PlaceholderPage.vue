<script setup lang="ts">
import { FileText } from '@lucide/vue';
import { useAppI18n } from '../locales';
const { t } = useAppI18n();
// AI modified: bias empty content toward the upper third while leaving room in short viewports.
</script>
<template>
  <section
    :aria-label="t('nav.placeholderRegion')"
    class="grid flex-1 grid-rows-[minmax(24px,1fr)_auto_minmax(48px,2fr)]"
  >
    <div class="row-start-2 flex flex-col items-center gap-3 px-4 text-center">
      <FileText
        :size="28"
        :stroke-width="1.25"
        class="text-muted-foreground/70"
        aria-hidden="true"
      />
      <p class="text-[13px] leading-5 text-muted-foreground">
        {{ t('nav.placeholderDescription') }}
      </p>
    </div>
  </section>
</template>
