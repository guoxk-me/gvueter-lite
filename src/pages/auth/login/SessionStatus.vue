<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, onMounted, watch } from 'vue';

import { Button } from '@/components/ui/button';

import { LoaderCircle, CircleAlert } from '@lucide/vue';
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '../../../auth/session';
import { safeReturnPath } from '../../../router/session-navigation';
import { appBrand } from '../../../config/brand';

const session = useSession();
const route = useRoute();
const router = useRouter();
const isBusy = computed(() =>
  ['unknown', 'restoring', 'signing-out'].includes(session.status.value),
);
const title = computed(() => {
  switch (session.status.value) {
    case 'recovery-error':
      return '暂时无法恢复登录';
    case 'logout-pending':
      return '退出尚未确认';
    case 'signing-out':
      return '正在退出登录';
    case 'changed':
      return '登录状态已变化';
    default:
      return '正在恢复登录';
  }
});
// AI modified: only a confirmed session can leave this gate for a protected destination.
async function continueToPage() {
  if (route.name !== 'session-status') return;
  const target = safeReturnPath(route.query.redirect);
  if (session.status.value === 'authenticated') await router.replace(target);
  else if (session.status.value === 'anonymous')
    await router.replace({ name: 'login', query: { redirect: target } });
}
async function retry() {
  if (session.status.value === 'logout-pending') await session.logout();
  else await session.reenter();
  await continueToPage();
}
async function goToLogin() {
  session.goToLogin();
  await continueToPage();
}
watch(
  title,
  (heading) => {
    document.title = `${heading} · ${appBrand.name} ${appBrand.edition}`;
  },
  { immediate: true },
);
onMounted(() => void continueToPage());
watch(session.status, () => void continueToPage());
</script>
<template>
  <main
    class="shell-theme flex min-h-dvh items-center justify-center bg-background px-5 py-10 text-foreground"
  >
    <section
      class="w-full max-w-[424px] rounded-xl border border-border bg-card p-8"
      :aria-busy="isBusy"
    >
      <component
        :is="isBusy ? LoaderCircle : CircleAlert"
        :size="24"
        aria-hidden="true"
        class="mb-5 text-primary"
        :class="isBusy && 'animate-spin motion-reduce:animate-none'"
      />
      <h1 class="text-xl font-semibold">{{ title }}</h1>
      <p role="status" class="mt-3 text-sm leading-6 text-stone-500">
        {{
          isBusy
            ? '请稍候…'
            : session.message.value ||
              (session.status.value === 'changed'
                ? '请重新进入，核实当前账号后继续。'
                : '已离开当前账号页面，服务端退出尚未确认。')
        }}
      </p>
      <div v-if="!isBusy" class="mt-6 flex gap-3">
        <Button @click="retry">{{
          session.status.value === 'logout-pending'
            ? '重试退出'
            : session.status.value === 'changed'
              ? '重新进入'
              : '重试'
        }}</Button>
        <Button variant="outline" @click="goToLogin">{{
          session.status.value === 'logout-pending' ? '重新登录' : '前往登录'
        }}</Button>
      </div>
    </section>
  </main>
</template>
