<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef } from 'vue';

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
import { Button } from '@/components/ui/button';

import { Eye, EyeOff, Info, LoaderCircle, CircleAlert } from '@lucide/vue';
import { useSession } from '../../../auth/session';
import { ApiError } from '../../../http';

const emit = defineEmits<{ authenticated: [] }>();
const session = useSession();
const username = shallowRef('');
const password = shallowRef('');
const isPasswordVisible = shallowRef(false);
const shouldRemember = shallowRef(false);
const hasSubmitted = shallowRef(false);
const isSubmitting = session.isSigningIn;
const errorMessage = shallowRef('');
const isHelpOpen = shallowRef(false);
const form = useTemplateRef<HTMLFormElement>('form');
const usernameError = computed(() => hasSubmitted.value && !username.value.trim());
const passwordError = computed(() => hasSubmitted.value && !password.value);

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
  try {
    if (
      await session.login({
        username: username.value.trim(),
        password: password.value,
        remember: shouldRemember.value,
      })
    ) {
      password.value = '';
      emit('authenticated');
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '登录失败，请重试。';
    if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
      await nextTick();
      const input = form.value?.elements.namedItem('password');
      if (input instanceof HTMLInputElement) input.focus();
    }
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
      <h1 id="login-title" class="text-2xl leading-[34px] font-semibold">登录</h1>
      <p
        class="mt-2 flex min-h-[21px] items-start gap-1.5 text-sm leading-[21px]"
        :class="errorMessage ? 'text-red-600' : 'text-stone-500'"
        role="status"
      >
        <CircleAlert v-if="errorMessage" :size="16" class="mt-0.5 shrink-0" aria-hidden="true" />
        {{ isSubmitting ? '正在验证账号，请稍候…' : errorMessage || '使用你的账号进入管理后台' }}
      </p>
    </div>
    <!-- AI modified: shared field and input-group composition keeps labels and password actions aligned. -->
    <FieldGroup class="gap-5">
      <Field class="relative gap-2" :data-invalid="usernameError || undefined">
        <Label for="login-username" class="text-[13px] leading-[19px] font-medium">用户名</Label>
        <Input
          id="login-username"
          :model-value="username"
          @update:model-value="username = String($event)"
          name="username"
          autocomplete="username"
          autocapitalize="none"
          :spellcheck="false"
          required
          :readonly="isSubmitting"
          :aria-invalid="usernameError"
          :aria-describedby="usernameError ? 'login-username-error' : undefined"
          placeholder="请输入用户名"
          class="h-11 rounded-lg px-3 text-sm shadow-none placeholder:text-stone-500 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-violet-100 focus-visible:ring-offset-2"
        />
        <p
          v-if="usernameError"
          id="login-username-error"
          role="alert"
          class="absolute top-full mt-0.5 text-xs leading-4 text-red-600"
        >
          请输入用户名。
        </p>
      </Field>
      <Field class="relative gap-2" :data-invalid="passwordError || undefined">
        <Label for="login-password" class="text-[13px] leading-[19px] font-medium">密码</Label>
        <InputGroup class="h-11">
          <InputGroupInput
            id="login-password"
            :model-value="password"
            @update:model-value="password = String($event)"
            name="password"
            :type="isPasswordVisible ? 'text' : 'password'"
            autocomplete="current-password"
            required
            :readonly="isSubmitting"
            :aria-invalid="passwordError"
            :aria-describedby="passwordError ? 'login-password-error' : undefined"
            placeholder="请输入密码"
            class="h-full"
          />
          <InputGroupAddon align="inline-end"
            ><InputGroupButton
              size="icon-sm"
              type="button"
              :aria-label="isPasswordVisible ? '隐藏密码' : '显示密码'"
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
          class="absolute top-full mt-0.5 text-xs leading-4 text-red-600"
        >
          请输入密码。
        </p>
      </Field>
    </FieldGroup>
    <div class="flex h-8 items-center justify-between gap-3 text-[13px] text-stone-500">
      <div class="flex h-8 items-center gap-2">
        <Checkbox
          id="login-remember"
          :model-value="shouldRemember"
          @update:model-value="shouldRemember = $event === true"
          :disabled="isSubmitting"
          class="focus-visible:ring-2 focus-visible:ring-violet-100 focus-visible:ring-offset-2"
        />
        <Label for="login-remember">记住我</Label>
      </div>
      <Popover v-model:open="isHelpOpen">
        <PopoverTrigger as-child>
          <Button
            variant="ghost"
            type="button"
            :disabled="isSubmitting"
            class="h-8 rounded-sm outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-primary data-[state=open]:underline motion-reduce:transition-none"
          >
            忘记密码？
          </Button>
        </PopoverTrigger>

        <PopoverContent
          side="top"
          align="end"
          :side-offset="8"
          :collision-padding="16"
          aria-label="重置密码说明"
          class="shell-theme shell-popover flex flex-row min-h-12 w-60 max-w-[calc(100vw-32px)] items-center gap-2 rounded-lg border border-border bg-popover p-3 text-[13px] leading-5 text-stone-500 shadow-[0_4px_12px_#1c191714] outline-none"
        >
          <Info :size="16" class="shrink-0" aria-hidden="true" />
          请联系管理员重置密码。
        </PopoverContent>
      </Popover>
    </div>
    <Button
      type="submit"
      :disabled="isSubmitting"
      class="h-11 w-full gap-2 rounded-lg text-sm font-medium shadow-none transition-colors hover:bg-violet-700 disabled:opacity-100 motion-reduce:transition-none"
    >
      <LoaderCircle
        v-if="isSubmitting"
        :size="16"
        class="animate-spin motion-reduce:animate-none"
        aria-hidden="true"
      />
      {{ isSubmitting ? '登录中…' : '登录' }}
    </Button>
  </form>
</template>
