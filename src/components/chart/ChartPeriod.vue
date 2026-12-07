<script setup lang="ts">
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppI18n } from '@/locales';
const days = defineModel<number>({ required: true });
const { t } = useAppI18n();
</script>
<template>
  <Select :model-value="String(days)" @update:model-value="days = $event === '30' ? 30 : 7"
    ><SelectTrigger class="w-32" :aria-label="t('pages.components.charts.period')"
      ><SelectValue /></SelectTrigger
    ><SelectContent
      ><SelectItem v-for="n in [7, 30]" :key="n" :value="String(n)">{{
        t('pages.components.charts.days', { n })
      }}</SelectItem></SelectContent
    ></Select
  >
</template>
