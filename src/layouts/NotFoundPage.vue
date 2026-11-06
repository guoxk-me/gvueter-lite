<script setup lang="ts">
import { RouterLink } from 'vue-router';
// AI modified: unknown URLs retain the shell without creating a persistent error tab.
</script>
<template>
  <section
    class="flex min-h-[390px] flex-col items-center justify-center gap-4 rounded-md bg-white"
  >
    <p class="text-sm text-muted-foreground">找不到这个页面，请检查地址或返回首页。</p>
    <Button as-child><RouterLink to="/">返回首页</RouterLink></Button>
  </section>
</template>
