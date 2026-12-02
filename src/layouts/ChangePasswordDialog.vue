<script setup lang="ts">
import { computed } from 'vue';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { FormDialog, type FormCrossRule, type FormField } from '@/components/form';
import { useSession } from '@/auth/session';
import { useAppI18n } from '@/locales';

interface PasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const passwordOpen = defineModel<boolean>('open', { required: true });
const { t } = useAppI18n();
const session = useSession();
const passwordContext = computed(() => ({
  mode: 'edit' as const,
  id: session.account.value?.user.id ?? 'password',
}));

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

const passwordFields = computed(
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
    ] as const satisfies readonly FormField<PasswordFormValues>[],
);

const passwordRules = computed<readonly FormCrossRule<PasswordFormValues>[]>(() => [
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

function loadPassword(): PasswordFormValues {
  return {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  };
}

async function submitPassword(values: PasswordFormValues) {
  await session.changePassword({
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
  });
  toast.success(t('auth.changePassword.success'));
}
</script>
<template>
  <FormDialog
    v-model:open="passwordOpen"
    :context="passwordContext"
    :title="t('auth.changePassword.title')"
    :description="t('auth.changePassword.description')"
    :fields="passwordFields"
    :rules="passwordRules"
    :load="loadPassword"
    :submit="submitPassword"
  />
</template>
