<script setup lang="ts">
import { computed } from 'vue';
import { Copy } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
const props = withDefaults(
  defineProps<{
    label: string;
    value?: string | number | null;
    span?: 1 | 2 | 3;
    copyable?: boolean;
  }>(),
  { span: 1 },
);
const { t } = useAppI18n();
const hasValue = computed(() => props.value != null && props.value !== '');
async function copy() {
  try {
    await navigator.clipboard.writeText(String(props.value));
    toast.success(t('clientError.copied'));
  } catch {
    toast.error(t('pages.components.detail.copyFailed'));
  }
}
</script>
<template>
  <div
    class="min-w-0"
    :class="
      span === 3
        ? 'col-span-full'
        : span === 2
          ? 'sm:col-[span_var(--description-double-span,2)]'
          : ''
    "
  >
    <dt class="text-xs text-muted-foreground">{{ label }}</dt>
    <dd class="mt-1 flex items-center gap-2 break-words text-sm font-medium">
      <span class="min-w-0"
        ><slot>{{ hasValue ? value : '—' }}</slot></span
      >
      <Button
        v-if="copyable && hasValue"
        type="button"
        variant="ghost"
        size="icon-sm"
        :aria-label="t('pages.components.detail.copy', { label })"
        @click="copy"
        ><Copy aria-hidden="true"
      /></Button>
    </dd>
  </div>
</template>
