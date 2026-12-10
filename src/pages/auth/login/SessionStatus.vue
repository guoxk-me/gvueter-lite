<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, onMounted, shallowRef, watch } from 'vue';

import { Button } from '@/components/ui/button';
import AuthPreferences from './AuthPreferences.vue';

import { LoaderCircle, CircleAlert } from '@lucide/vue';
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '../../../auth/session';
import { safeReturnPath } from '../../../router/session-navigation';
import { appBrand } from '../../../config/brand';
import { useAppI18n } from '../../../locales';

const { t, locale } = useAppI18n();
const session = useSession();
const route = useRoute();
const router = useRouter();
// AI modified: keep recovery actions locked while the router resolves the next page.
const isNavigating = shallowRef(false);
const navigationError = shallowRef('');
const isBusy = computed(
  () =>
    isNavigating.value || ['unknown', 'restoring', 'signing-out'].includes(session.status.value),
);
const title = computed(() => {
  switch (session.status.value) {
    case 'recovery-error':
      return t('auth.status.recoveryError');
    case 'logout-pending':
      return t('auth.status.logoutPending');
    case 'signing-out':
      return t('auth.status.signingOut');
    case 'changed':
      return t('auth.status.changed');
    default:
      return t('auth.status.restoring');
  }
});
// AI modified: only a confirmed session can leave this gate for a protected destination.
async function continueToPage() {
  if (
    isNavigating.value ||
    route.name !== 'session-status' ||
    !['authenticated', 'anonymous'].includes(session.status.value)
  )
    return;
  navigationError.value = '';
  isNavigating.value = true;
  const target = safeReturnPath(route.query.redirect, router);
  try {
    const failure = await router.replace(
      session.status.value === 'authenticated'
        ? target
        : { name: 'login', query: { redirect: target } },
    );
    if (failure) navigationError.value = t('clientError.navigation');
  } catch {
    navigationError.value = t('clientError.navigation');
  } finally {
    isNavigating.value = false;
  }
}
async function retry() {
  if (isBusy.value) return;
  if (navigationError.value) return continueToPage();
  if (session.status.value === 'logout-pending') await session.logout();
  else await session.reenter();
}
function goToLogin() {
  if (isBusy.value) return;
  session.goToLogin();
}
watch(
  [title, locale, () => appBrand.name, () => appBrand.edition],
  ([heading]) => {
    document.title = `${heading} · ${appBrand.name} ${appBrand.edition}`;
  },
  { immediate: true },
);
onMounted(() => void continueToPage());
watch(session.status, () => void continueToPage());
</script>
<template>
  <main
    class="shell-theme flex min-h-dvh items-center justify-center bg-background px-5 py-14 text-foreground"
  >
    <section
      class="w-full max-w-[424px] rounded-xl border border-border bg-card p-6 sm:p-8"
      :aria-busy="isBusy"
    >
      <!-- AI modified: pair the controls with the icon to leave room for longer status titles. -->
      <div class="mb-5 flex items-center justify-between gap-3">
        <component
          :is="isBusy ? LoaderCircle : CircleAlert"
          :size="24"
          aria-hidden="true"
          class="shrink-0 text-primary"
          :class="isBusy && 'animate-spin motion-reduce:animate-none'"
        />
        <div class="-mr-2 flex shrink-0 items-center gap-1">
          <AuthPreferences />
        </div>
      </div>
      <h1 class="text-xl font-semibold">{{ title }}</h1>
      <p :role="isBusy ? 'status' : 'alert'" class="mt-3 text-sm leading-6 text-muted-foreground">
        {{
          isBusy
            ? t('auth.status.pleaseWait')
            : navigationError ||
              session.message.value ||
              (session.status.value === 'changed'
                ? t('auth.status.changedDefault')
                : t('auth.status.logoutPendingDefault'))
        }}
      </p>
      <div v-if="!isBusy" class="mt-6 flex gap-3">
        <Button @click="retry">{{
          session.status.value === 'logout-pending'
            ? t('auth.status.retryLogout')
            : session.status.value === 'changed'
              ? t('auth.status.reenter')
              : t('auth.status.retry')
        }}</Button>
        <Button variant="outline" @click="goToLogin">{{
          session.status.value === 'logout-pending'
            ? t('auth.status.relogin')
            : t('auth.status.goToLogin')
        }}</Button>
      </div>
    </section>
  </main>
</template>
