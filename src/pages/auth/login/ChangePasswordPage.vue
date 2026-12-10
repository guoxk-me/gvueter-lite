<script setup lang="ts">
import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  useChangePasswordForm,
  type PasswordFormValues,
} from '@/features/auth/use-change-password-form';
import { LogOut, ShieldCheck } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import AuthPreferences from './AuthPreferences.vue';
import { SchemaForm } from '@/components/form';
import { appBrand } from '@/config/brand';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { safeReturnPath } from '@/router/session-navigation';

const { t, locale } = useAppI18n();
const router = useRouter();
const route = useRoute();
const session = useSession();

watch(
  [locale, () => appBrand.name, () => appBrand.edition],
  () => {
    document.title = `${t('auth.changePassword.title')} · ${appBrand.name} ${appBrand.edition}`;
  },
  { immediate: true },
);

const { passwordFields, passwordRules, loadPassword, submitPassword } = useChangePasswordForm();
const initialValues = loadPassword();

async function handleSubmit(values: PasswordFormValues) {
  await submitPassword(values);
  await router.replace(safeReturnPath(route.query.redirect, router));
}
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

      <section
        class="rounded-xl border border-border bg-card p-6 sm:p-8"
        :aria-label="t('auth.changePassword.title')"
      >
        <div class="mb-5 space-y-2.5">
          <!-- AI modified: keep the instructions full width when the translated title wraps. -->
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"
              >
                <ShieldCheck :size="20" aria-hidden="true" />
              </span>
              <h1 class="min-w-0 text-lg font-semibold text-foreground">
                {{ t('auth.changePassword.title') }}
              </h1>
            </div>
            <div class="-mr-2 flex shrink-0 items-center gap-1">
              <AuthPreferences />
            </div>
          </div>
          <p class="text-xs leading-5 text-muted-foreground">
            {{ t('auth.changePassword.forcedDescription') }}
          </p>
        </div>

        <SchemaForm
          :fields="passwordFields"
          :rules="passwordRules"
          :initial-values="initialValues"
          :submit="handleSubmit"
        >
          <template #actions="{ isSubmitting }">
            <div class="mt-2 flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                :disabled="isSubmitting"
                @click="session.logout()"
              >
                <LogOut :size="15" aria-hidden="true" />
                {{ t('nav.logout') }}
              </Button>
              <Button type="submit" :disabled="isSubmitting">
                {{
                  isSubmitting
                    ? t('auth.changePassword.submitting')
                    : t('auth.changePassword.submit')
                }}
              </Button>
            </div>
          </template>
        </SchemaForm>
      </section>
    </div>
  </main>
</template>
