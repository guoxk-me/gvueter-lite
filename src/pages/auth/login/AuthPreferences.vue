<script setup lang="ts">
import { ColorModeSwitcher, LocaleSwitcher } from '@/components/preferences';
import { TooltipProvider } from '@/components/ui/tooltip';
</script>

<template>
  <!-- AI modified: standalone cards share the header's hover delay and keyboard focus behavior. -->
  <TooltipProvider :delay-duration="350" ignore-non-keyboard-focus>
    <LocaleSwitcher with-tooltip />
    <ColorModeSwitcher with-tooltip />
  </TooltipProvider>
</template>
