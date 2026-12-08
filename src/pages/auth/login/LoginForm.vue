<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { usePendingRecovery } from './use-pending-recovery';
import RecoverAccountDialog from './RecoverAccountDialog.vue';
import { PinInput, PinInputGroup, PinInputSlot } from '@/components/ui/pin-input';
import { computed, watch, nextTick, onBeforeUnmount, shallowRef, useTemplateRef } from 'vue';

import { FieldGroup, Field } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';

import { Eye, EyeOff, Info, LoaderCircle, CircleAlert } from '@lucide/vue';
import { useSession } from '../../../auth/session';
import { ApiError } from '../../../http';
import { useAppI18n } from '../../../locales';

const props = defineProps<{ enterAccount: () => Promise<void> }>();
const { t } = useAppI18n();
const session = useSession();
const username = shallowRef('');
const recovery = usePendingRecovery();
const rejectedRecoveryUser = shallowRef('');
const isRecoveryOpen = shallowRef(false);
const needsOtp = shallowRef(false);
const otpDigits = shallowRef<string[]>([]);
watch(username, () => {
  needsOtp.value = false;
  otpDigits.value = [];
});
const password = shallowRef('');
const isPasswordVisible = shallowRef(false);
const shouldRemember = shallowRef(false);
const hasSubmitted = shallowRef(false);
// AI modified: keep the same form visible and locked through the route handoff.
const isEntering = shallowRef(false);
const isSubmitting = computed(() => session.isSigningIn.value || isEntering.value);
const hasSession = computed(() => session.status.value === 'authenticated');
const errorMessage = shallowRef('');
const isHelpOpen = shallowRef(false);
const form = useTemplateRef<HTMLFormElement>('form');
const usernameError = computed(() => hasSubmitted.value && !username.value.trim());
const passwordError = computed(() => hasSubmitted.value && !password.value);

// AI modified: compile sample credentials only into builds that start the mock session gateway.
const demoAccounts =
  import.meta.env.MODE === 'mock-demo' ||
  (import.meta.env.DEV && import.meta.env.VITE_API_MODE !== 'real')
    ? ([
        { username: 'admin', password: '123456', role: 'superAdmin', scope: 'superAdminScope' },
        {
          username: 'lin.wei',
          password: 'demo-only',
          role: 'specialist',
          scope: 'specialistScope',
        },
      ] as const)
    : [];

function selectDemoAccount(account: (typeof demoAccounts)[number]) {
  username.value = account.username;
  password.value = account.password;
  hasSubmitted.value = false;
  errorMessage.value = '';
}

// AI modified: await the session gateway before navigating; preserve input on failure and cancel stale UI work.
onBeforeUnmount(() => session.cancelLogin());
async function submitLogin() {
  if (isSubmitting.value) return;
  hasSubmitted.value = true;
  if (usernameError.value || passwordError.value) {
    await nextTick();
    const input = form.value?.elements.namedItem(usernameError.value ? 'username' : 'password');
    if (input instanceof HTMLInputElement) input.focus();
    return;
  }
  isHelpOpen.value = false;
  errorMessage.value = '';
  isEntering.value = true;
  try {
    if (
      hasSession.value ||
      (await session.login({
        username: username.value.trim(),
        password: password.value,
        remember: shouldRemember.value,
        ...(needsOtp.value ? { otpCode: otpDigits.value.join('') } : {}),
      }))
    ) {
      if (recovery.has(username.value)) recovery.set(username.value, false);
      await props.enterAccount();
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : t('auth.login.failedFallback');
    if (
      error instanceof ApiError &&
      (error.code === 'TOTP_REQUIRED' || error.code === 'INVALID_TOTP')
    ) {
      needsOtp.value = true;
      otpDigits.value = [];
      errorMessage.value = t(
        error.code === 'INVALID_TOTP' ? 'auth.factors.invalidOtp' : 'auth.factors.enterOtp',
      );
      await nextTick();
      form.value?.querySelector<HTMLInputElement>('[data-slot="pin-input-slot"]')?.focus();
    }
    if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
      if (recovery.has(username.value)) rejectedRecoveryUser.value = username.value.trim();
      await nextTick();
      const input = form.value?.elements.namedItem('password');
      if (input instanceof HTMLInputElement) input.focus();
    }
  } finally {
    isEntering.value = false;
  }
}
</script>

<template>
  <form
    ref="form"
    novalidate
    aria-labelledby="login-title"
    :aria-busy="isSubmitting"
    class="flex flex-col gap-6 rounded-xl border border-border bg-card p-6 sm:p-8"
    @submit.prevent="submitLogin"
  >
    <div>
      <h1 id="login-title" class="text-2xl leading-[34px] font-semibold">
        {{ t('auth.login.title') }}
      </h1>
      <p
        class="mt-2 flex min-h-[21px] items-start gap-1.5 text-sm leading-[21px]"
        :class="errorMessage ? 'text-destructive' : 'text-muted-foreground'"
        role="status"
      >
        <CircleAlert v-if="errorMessage" :size="16" class="mt-0.5 shrink-0" aria-hidden="true" />
        {{ isSubmitting ? t('auth.login.verifying') : errorMessage || t('auth.login.subtitle') }}
      </p>
    </div>
    <!-- AI modified: shared field and input-group composition keeps labels and password actions aligned. -->
    <FieldGroup class="gap-5">
      <Field class="relative gap-2" :data-invalid="usernameError || undefined">
        <Label for="login-username" class="text-[13px] leading-[19px] font-medium">{{
          t('auth.login.username')
        }}</Label>
        <Input
          id="login-username"
          :model-value="username"
          @update:model-value="username = String($event)"
          name="username"
          autocomplete="username"
          autocapitalize="none"
          :spellcheck="false"
          required
          :readonly="isSubmitting || hasSession"
          :aria-invalid="usernameError"
          :aria-describedby="usernameError ? 'login-username-error' : undefined"
          :placeholder="t('auth.login.usernamePlaceholder')"
          class="h-11 rounded-lg px-3 text-sm shadow-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-2"
        />
        <p
          v-if="usernameError"
          id="login-username-error"
          role="alert"
          class="absolute top-full mt-0.5 text-xs leading-4 text-destructive"
        >
          {{ t('auth.login.usernameRequired') }}
        </p>
      </Field>
      <Field class="relative gap-2" :data-invalid="passwordError || undefined">
        <Label for="login-password" class="text-[13px] leading-[19px] font-medium">{{
          t('auth.login.password')
        }}</Label>
        <InputGroup class="h-11">
          <InputGroupInput
            id="login-password"
            :model-value="password"
            @update:model-value="password = String($event)"
            name="password"
            :type="isPasswordVisible ? 'text' : 'password'"
            autocomplete="current-password"
            required
            :readonly="isSubmitting || hasSession"
            :aria-invalid="passwordError"
            :aria-describedby="passwordError ? 'login-password-error' : undefined"
            :placeholder="t('auth.login.passwordPlaceholder')"
            class="h-full"
          />
          <InputGroupAddon align="inline-end"
            ><InputGroupButton
              size="icon-sm"
              type="button"
              :aria-label="
                isPasswordVisible ? t('auth.login.hidePassword') : t('auth.login.showPassword')
              "
              aria-controls="login-password"
              :disabled="isSubmitting"
              class="size-8"
              @click="isPasswordVisible = !isPasswordVisible"
            >
              <component
                :is="isPasswordVisible ? Eye : EyeOff"
                :size="18"
                :stroke-width="1.7"
                aria-hidden="true"
              /> </InputGroupButton
          ></InputGroupAddon>
        </InputGroup>
        <p
          v-if="passwordError"
          id="login-password-error"
          role="alert"
          class="absolute top-full mt-0.5 text-xs leading-4 text-destructive"
        >
          {{ t('auth.login.passwordRequired') }}
        </p>
      </Field>
      <Field v-if="needsOtp" class="gap-2">
        <Label for="login-otp">{{ t('auth.factors.otp') }}</Label>
        <PinInput id="login-otp" v-model="otpDigits" type="number" otp :disabled="isSubmitting">
          <PinInputGroup
            ><PinInputSlot
              v-for="index in 6"
              :key="index"
              :index="index - 1"
              :aria-label="t('auth.factors.otp')"
          /></PinInputGroup>
        </PinInput>
      </Field>
    </FieldGroup>
    <div class="flex h-8 items-center justify-between gap-3 text-[13px] text-muted-foreground">
      <div class="flex h-8 items-center gap-2">
        <Checkbox
          id="login-remember"
          :model-value="shouldRemember"
          @update:model-value="shouldRemember = $event === true"
          :disabled="isSubmitting || hasSession"
          class="focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-2"
        />
        <Label for="login-remember">{{ t('auth.login.rememberMe') }}</Label>
      </div>
      <Popover v-model:open="isHelpOpen">
        <PopoverTrigger as-child>
          <Button
            variant="ghost"
            type="button"
            :disabled="isSubmitting"
            class="h-8 rounded-sm outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-primary data-[state=open]:underline motion-reduce:transition-none"
          >
            {{ t('auth.login.forgotPassword') }}
          </Button>
        </PopoverTrigger>

        <PopoverContent
          side="top"
          align="end"
          :side-offset="8"
          :collision-padding="16"
          :aria-label="t('auth.login.forgotPasswordLabel')"
          class="shell-theme shell-popover flex flex-row min-h-12 w-60 max-w-[calc(100vw-32px)] items-center gap-2 rounded-lg border border-border bg-popover p-3 text-[13px] leading-5 text-muted-foreground shadow-[var(--shell-shadow-popover)] outline-none"
        >
          <Info :size="16" class="shrink-0" aria-hidden="true" />
          <div>
            <span>{{ t('auth.login.forgotPasswordHelp') }}</span>
            <Button
              type="button"
              variant="link"
              class="h-auto p-0"
              @click="
                isHelpOpen = false;
                isRecoveryOpen = true;
              "
              >{{ t('auth.factors.useRecovery') }}</Button
            >
          </div>
        </PopoverContent>
      </Popover>
    </div>
    <Button
      type="submit"
      :disabled="isSubmitting"
      class="h-11 w-full gap-2 rounded-lg text-sm font-medium shadow-none transition-colors hover:bg-primary/90 disabled:opacity-100 motion-reduce:transition-none"
    >
      <LoaderCircle
        v-if="isSubmitting"
        :size="16"
        class="animate-spin motion-reduce:animate-none"
        aria-hidden="true"
      />
      {{
        isSubmitting
          ? t('auth.login.submitting')
          : hasSession
            ? t('common.retry')
            : t('auth.login.submit')
      }}
    </Button>
    <section v-if="demoAccounts.length" aria-labelledby="demo-accounts-label" class="grid gap-2">
      <Separator />
      <p id="demo-accounts-label" class="text-xs text-muted-foreground">
        {{ t('auth.login.demoAccounts.label') }}
      </p>
      <div class="grid grid-cols-2 gap-2">
        <Button
          v-for="account in demoAccounts"
          :key="account.username"
          type="button"
          variant="outline"
          size="sm"
          :disabled="isSubmitting || hasSession"
          @click="selectDemoAccount(account)"
        >
          <span>{{ t(`auth.login.demoAccounts.${account.role}`) }}</span>
          <span class="text-xs text-muted-foreground">{{
            t(`auth.login.demoAccounts.${account.scope}`)
          }}</span>
        </Button>
      </div>
    </section>
  </form>
  <RecoverAccountDialog
    v-model:open="isRecoveryOpen"
    :initial-username="username"
    :recovery="recovery"
    :rejected-user="rejectedRecoveryUser"
    @submitted="rejectedRecoveryUser = ''"
    @sign-in="
      (account) => {
        username = account;
        password = '';
      }
    "
  />
</template>
