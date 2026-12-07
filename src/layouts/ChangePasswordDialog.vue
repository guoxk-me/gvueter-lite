<script setup lang="ts">
import { computed } from 'vue';
import { useChangePasswordForm } from '@/features/auth/use-change-password-form';
import { FormDialog } from '@/components/form';
import { useSession } from '@/auth/session';
import { useAppI18n } from '@/locales';

const passwordOpen = defineModel<boolean>('open', { required: true });
const { t } = useAppI18n();
const session = useSession();
const passwordContext = computed(() => ({
  mode: 'edit' as const,
  id: session.account.value?.user.id ?? 'password',
}));

const { passwordFields, passwordRules, loadPassword, submitPassword } = useChangePasswordForm();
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
