<script setup lang="ts">
import { Badge } from '@/components/ui/badge';
import { useDict } from './use-dict';
const props = defineProps<{ code: string; entry: string }>();
const { label, variant, badgeClass } = useDict(() => props.code);
</script>
<template>
  <Badge :variant="variant(entry)" :class="badgeClass(entry)">{{ label(entry) }}</Badge>
</template>
