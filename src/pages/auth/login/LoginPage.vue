<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { onMounted } from 'vue';

import { useRouter, useRoute } from 'vue-router';
import { safeReturnPath } from '../../../router/session-navigation';
import { appBrand } from '../../../config/brand';
import LoginForm from './LoginForm.vue';

const router = useRouter();
const route = useRoute();
// AI modified: login owns its title; navigation accepts only a safe return path after session verification.
onMounted(() => {
  document.title = `登录 · ${appBrand.name} ${appBrand.edition}`;
});
</script>

<template>
  <main
    class="shell-theme flex min-h-dvh items-center justify-center bg-background px-5 py-10 text-foreground [font-family:-apple-system,BlinkMacSystemFont,'Segoe_UI','PingFang_SC','Microsoft_Yahei',sans-serif]"
  >
    <div class="flex w-full max-w-[424px] flex-col gap-6">
      <div class="flex h-8 items-center justify-center gap-2.5" aria-label="Gvueter Lite">
        <img :src="appBrand.logoUrl" alt="" class="size-8" width="32" height="32" />
        <span class="text-[23px] font-semibold tracking-[-.8px]">{{ appBrand.name }}</span>
        <span class="text-[13px] text-stone-500">{{ appBrand.edition }}</span>
      </div>
      <LoginForm @authenticated="router.replace(safeReturnPath(route.query.redirect))" />
      <p class="text-center text-xs leading-[18px] text-stone-500">
        账号由管理员创建，如需访问请联系管理员。
      </p>
    </div>
  </main>
</template>
