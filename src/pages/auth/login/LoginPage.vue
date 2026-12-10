<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { watch } from 'vue';

import { useRouter, useRoute } from 'vue-router';
import AuthPreferences from './AuthPreferences.vue';
import { useSession } from '../../../auth/session';
import { safeReturnPath } from '../../../router/session-navigation';
import { appBrand } from '../../../config/brand';
import { useAppI18n } from '../../../locales';
import LoginForm from './LoginForm.vue';

const { t, locale } = useAppI18n();
const router = useRouter();
const route = useRoute();
const session = useSession();
// AI modified: await the actual destination, including forced password changes.
async function enterAccount() {
  const redirect = safeReturnPath(route.query.redirect, router);
  const failure = await router.replace(
    session.account.value?.mustChangePassword
      ? { name: 'change-password', query: { redirect } }
      : redirect,
  );
  if (failure) throw new Error(t('clientError.navigation'));
}
// AI modified: login owns its title and updates immediately when locale changes.
watch(
  [locale, () => appBrand.name, () => appBrand.edition],
  () => {
    document.title = `${t('auth.login.title')} · ${appBrand.name} ${appBrand.edition}`;
  },
  { immediate: true },
);
</script>

<template>
  <main
    class="shell-theme flex min-h-dvh items-center justify-center bg-background px-5 py-14 text-foreground"
  >
    <div class="flex w-full max-w-[424px] flex-col gap-6">
      <div
        class="flex h-8 items-center justify-center gap-2.5"
        :aria-label="`${appBrand.name} ${appBrand.edition}`"
      >
        <img :src="appBrand.logoUrl" alt="" class="size-8" width="32" height="32" />
        <span class="text-[23px] font-semibold tracking-[-.8px]">{{ appBrand.name }}</span>
        <span class="text-[13px] text-muted-foreground">{{ appBrand.edition }}</span>
      </div>
      <p v-if="appBrand.description" class="text-center text-sm text-muted-foreground">
        {{ appBrand.description }}
      </p>
      <LoginForm :enter-account="enterAccount">
        <template #header-actions>
          <AuthPreferences />
        </template>
      </LoginForm>
      <p class="text-center text-xs leading-[18px] text-muted-foreground">
        {{ appBrand.footer || t('auth.login.adminNotice') }}
      </p>
    </div>
  </main>
</template>
