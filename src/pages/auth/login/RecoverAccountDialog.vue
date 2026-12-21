<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import type { usePendingRecovery } from './use-pending-recovery';
import { ApiError } from '@/http';
import { isDefiniteRejection } from '@/query/error-policy';
import { recoverAccount } from '@/api/auth';
import { useAppI18n } from '@/locales';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Field } from '@/components/ui/field';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'vue-sonner';

const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{
  initialUsername: string;
  recovery: ReturnType<typeof usePendingRecovery>;
  rejectedUser: string;
}>();
const emit = defineEmits<{ submitted: []; signIn: [username: string] }>();
const { t } = useAppI18n();
const username = shallowRef('');
const password = shallowRef('');
const confirmation = shallowRef('');
const code = shallowRef('');
const error = shallowRef('');
const isSaving = shallowRef(false);
const account = computed(() => username.value.trim());
const needsVerification = computed(() => !isSaving.value && props.recovery.has(account.value));
// AI modified: open a fresh form on each attempt so hidden recovery credentials cannot reappear.
watch(
  open,
  (visible) => {
    if (!visible) {
      password.value = confirmation.value = code.value = '';
      return;
    }
    username.value = props.initialUsername;
    password.value = confirmation.value = code.value = error.value = '';
  },
  { immediate: true },
);
async function submit() {
  if (isSaving.value || needsVerification.value) return;
  error.value = '';
  if (password.value !== confirmation.value) {
    error.value = t('auth.changePassword.confirmPasswordMismatch');
    return;
  }
  isSaving.value = true;
  emit('submitted');
  props.recovery.set(account.value, true);
  try {
    await recoverAccount(username.value.trim(), code.value.trim(), password.value);
    props.recovery.set(account.value, false);
    // AI modified: discard old sign-in credentials, even when the account name is unchanged.
    emit('signIn', account.value);
    open.value = false;
    password.value = confirmation.value = code.value = '';
    toast.success(t('auth.factors.recovered'));
  } catch (cause) {
    // AI modified: a transport failure can arrive after the server has consumed the one-time code.
    if (
      isDefiniteRejection(cause) ||
      (cause instanceof ApiError && cause.status === 429 && cause.code === 'RATE_LIMITED')
    ) {
      props.recovery.set(account.value, false);
      error.value = cause instanceof Error ? cause.message : t('form.loadFailed');
    } else {
      password.value = confirmation.value = code.value = '';
      emit('signIn', account.value);
    }
  } finally {
    isSaving.value = false;
  }
}
</script>
<template>
  <Dialog
    :open="open"
    @update:open="
      (next) => {
        if (!isSaving) open = next;
      }
    "
  >
    <DialogContent class="max-h-[90dvh] overflow-y-auto" :show-close-button="!isSaving">
      <DialogHeader
        ><DialogTitle>{{ t('auth.factors.recover') }}</DialogTitle
        ><DialogDescription>{{ t('auth.factors.description') }}</DialogDescription></DialogHeader
      >
      <form class="grid gap-3" @submit.prevent="submit">
        <Field
          ><Label for="recover-username">{{ t('auth.login.username') }}</Label
          ><Input
            id="recover-username"
            :model-value="username"
            @update:model-value="username = String($event)"
            autocomplete="username"
            required
            :disabled="isSaving"
        /></Field>
        <template v-if="needsVerification">
          <p role="alert" class="text-sm">{{ t('auth.factors.recoveryUncertain') }}</p>
          <DialogFooter>
            <Button
              v-if="rejectedUser === account"
              type="button"
              variant="outline"
              @click="recovery.set(account, false)"
              >{{ t('auth.factors.recoveryAgain') }}</Button
            >
            <Button
              type="button"
              @click="
                emit('signIn', account);
                open = false;
              "
              >{{ t('auth.status.goToLogin') }}</Button
            >
          </DialogFooter>
        </template>
        <template v-else>
          <Field
            ><Label for="recover-code">{{ t('auth.factors.code') }}</Label
            ><Input
              id="recover-code"
              :model-value="code"
              @update:model-value="code = String($event)"
              autocomplete="off"
              type="password"
              required
              :disabled="isSaving"
          /></Field>
          <Field
            ><Label for="recover-password">{{ t('auth.changePassword.newPassword') }}</Label
            ><Input
              id="recover-password"
              :model-value="password"
              @update:model-value="password = String($event)"
              autocomplete="new-password"
              type="password"
              required
              :disabled="isSaving"
          /></Field>
          <Field
            ><Label for="recover-confirm">{{ t('auth.changePassword.confirmPassword') }}</Label
            ><Input
              id="recover-confirm"
              :model-value="confirmation"
              @update:model-value="confirmation = String($event)"
              autocomplete="new-password"
              type="password"
              required
              :disabled="isSaving"
          /></Field>
          <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
          <DialogFooter
            ><Button type="submit" :disabled="isSaving">{{
              isSaving ? t('common.saving') : t('auth.factors.confirm')
            }}</Button></DialogFooter
          >
        </template>
      </form>
    </DialogContent>
  </Dialog>
</template>
