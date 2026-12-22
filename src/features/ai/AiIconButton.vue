<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

defineOptions({ inheritAttrs: false });
defineProps<{ label: string; tooltip?: string }>();
</script>
<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <span class="inline-flex shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          class="size-8 shrink-0 text-muted-foreground hover:text-foreground"
          :aria-label="label"
          v-bind="$attrs"
          ><slot
        /></Button>
      </span>
    </TooltipTrigger>
    <TooltipContent class="shell-theme shell-popover">{{ tooltip ?? label }}</TooltipContent>
  </Tooltip>
</template>
