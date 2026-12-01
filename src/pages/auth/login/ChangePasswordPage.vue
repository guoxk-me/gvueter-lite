<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { LogOut, ShieldCheck } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { ColorModeSwitcher, LocaleSwitcher } from '@/components/preferences';
import { SchemaForm, type FormCrossRule, type FormField } from '@/components/form';
import { appBrand } from '@/config/brand';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { safeReturnPath } from '@/router/session-navigation';

interface ChangePasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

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

const passwordSchema = computed(() =>
  z
    .string()
    .min(8, t('auth.changePassword.passwordRule'))
    .max(64, t('auth.changePassword.passwordRule'))
    .refine(
      (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
      t('auth.changePassword.passwordRule'),
    ),
);

const fields = computed(
  () =>
    [
      {
        name: 'currentPassword',
        label: t('auth.changePassword.currentPassword'),
        control: 'password',
        rule: z.string().min(1, t('auth.changePassword.currentPasswordRequired')),
        props: {
          placeholder: t('auth.changePassword.currentPasswordPlaceholder'),
          autocomplete: 'current-password',
        },
      },
      {
        name: 'newPassword',
        label: t('auth.changePassword.newPassword'),
        control: 'password',
        description: t('auth.changePassword.passwordRule'),
        rule: passwordSchema.value,
        props: {
          placeholder: t('auth.changePassword.newPasswordPlaceholder'),
          autocomplete: 'new-password',
        },
      },
      {
        name: 'confirmPassword',
        label: t('auth.changePassword.confirmPassword'),
        control: 'password',
        rule: z.string().min(1, t('auth.changePassword.confirmPasswordRequired')),
        props: {
          placeholder: t('auth.changePassword.confirmPasswordPlaceholder'),
          autocomplete: 'new-password',
        },
      },
    ] as const satisfies readonly FormField<ChangePasswordValues>[],
);

const rules = computed<readonly FormCrossRule<ChangePasswordValues>[]>(() => [
  {
    id: 'confirmPasswordMatch',
    dependencies: ['newPassword', 'confirmPassword'],
    target: 'confirmPassword',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: (values) =>
      values.confirmPassword && values.newPassword !== values.confirmPassword
        ? t('auth.changePassword.confirmPasswordMismatch')
        : undefined,
  },
  {
    id: 'newPasswordDifferent',
    dependencies: ['currentPassword', 'newPassword'],
    target: 'newPassword',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: (values) =>
      values.currentPassword && values.newPassword && values.currentPassword === values.newPassword
        ? t('auth.changePassword.sameAsCurrent')
        : undefined,
  },
]);

const initialValues: ChangePasswordValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

async function handleSubmit(values: ChangePasswordValues) {
  await session.changePassword({
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
  });
  toast.success(t('auth.changePassword.success'));
  await router.replace(safeReturnPath(route.query.redirect));
}
</script>

<template>
  <main
    class="shell-theme relative flex min-h-dvh items-center justify-center bg-background px-5 py-14 text-foreground [font-family:-apple-system,BlinkMacSystemFont,'Segoe_UI','PingFang_SC','Microsoft_Yahei',sans-serif]"
  >
    <div class="absolute top-3 right-3 flex items-center gap-1 sm:top-4 sm:right-4">
      <LocaleSwitcher />
      <ColorModeSwitcher />
    </div>
    <div class="flex w-full max-w-[440px] flex-col gap-6">
      <div
        class="flex h-8 items-center justify-center gap-2.5"
        :aria-label="`${appBrand.name} ${appBrand.edition}`"
      >
        <img :src="appBrand.logoUrl" alt="" class="size-8" width="32" height="32" />
        <span class="text-[23px] font-semibold tracking-[-.8px]">{{ appBrand.name }}</span>
        <span class="text-[13px] text-muted-foreground">{{ appBrand.edition }}</span>
      </div>

      <section
        class="rounded-2xl border border-border/70 bg-card p-6 shadow-sm sm:p-7"
        :aria-label="t('auth.changePassword.title')"
      >
        <div class="mb-5 flex items-start gap-3">
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"
          >
            <ShieldCheck :size="20" aria-hidden="true" />
          </span>
          <div class="min-w-0">
            <h1 class="text-lg font-semibold text-foreground">
              {{ t('auth.changePassword.title') }}
            </h1>
            <p class="mt-1 text-xs leading-5 text-muted-foreground">
              {{ t('auth.changePassword.forcedDescription') }}
            </p>
          </div>
        </div>

        <SchemaForm
          :fields="fields"
          :rules="rules"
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
