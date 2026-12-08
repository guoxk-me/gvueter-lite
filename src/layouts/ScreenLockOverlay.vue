<script setup lang="ts">
import { onScopeDispose, shallowRef } from 'vue';
import { Eye, EyeOff, LoaderCircle, LockKeyhole } from '@lucide/vue';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { verifyOwnPassword } from '@/api/auth';
import { appBrand } from '@/config/brand';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { ApiError } from '@/http';

const props = defineProps<{
  context: string;
  exitBlocked?: boolean;
  unlock: (context: string) => void;
}>();
const emit = defineEmits<{ close: [] }>();
const session = useSession();
const { t } = useAppI18n();
const password = shallowRef('');
const showPassword = shallowRef(false);
const isVerifying = shallowRef(false);
const isConfirmingExit = shallowRef(false);
const failure = shallowRef('');
const request = new AbortController();
onScopeDispose(() => request.abort());

function keepShortcutsInDialog(event: KeyboardEvent) {
  event.stopPropagation();
  if ((event.metaKey || event.ctrlKey) && ['k', 'p'].includes(event.key.toLowerCase()))
    event.preventDefault();
}

// AI modified: a verification response belongs only to the mounted account and lock screen.
async function submitPassword() {
  if (isVerifying.value || !password.value) return;
  failure.value = '';
  isVerifying.value = true;
  try {
    await verifyOwnPassword(password.value, props.context, request.signal);
    if (request.signal.aborted) return;
    await session.refreshAfterUnlock(props.context);
    if (!request.signal.aborted) props.unlock(props.context);
  } catch (error) {
    if (request.signal.aborted) return;
    // AI modified: the threshold may have revoked this session. Restore before allowing another attempt.
    if (error instanceof ApiError && error.code === 'LOGIN_RETRY_LATER') {
      await session.refreshAfterUnlock(props.context);
      if (request.signal.aborted) return;
    }
    failure.value =
      error instanceof ApiError && error.code === 'INVALID_CREDENTIALS'
        ? t('shell.screenLock.wrongPassword')
        : error instanceof Error
          ? error.message
          : t('common.unknownError');
  } finally {
    isVerifying.value = false;
  }
}
</script>

<template>
  <Dialog :open="true">
    <DialogContent
      :show-close-button="false"
      aria-modal="true"
      class="z-[2147483647] max-h-[95dvh] overflow-y-auto gap-5 p-6 sm:p-8 data-open:animate-none"
      overlay-class="z-[2147483646] bg-background backdrop-blur-xl data-open:animate-none"
      @escape-key-down.prevent
      @interact-outside.prevent
      @keydown="keepShortcutsInDialog"
      @close-auto-focus.prevent="emit('close')"
    >
      <div class="flex items-center gap-2 text-muted-foreground">
        <img :src="appBrand.logoUrl" alt="" class="size-5 object-contain" />
        <span class="text-sm">{{ appBrand.name }} {{ appBrand.edition }}</span>
        <LockKeyhole class="ms-auto size-4" aria-hidden="true" />
      </div>
      <div class="flex items-center gap-3">
        <span
          class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-semibold"
          aria-hidden="true"
        >
          <img
            v-if="session.account.value?.user.avatarUrl"
            :src="session.account.value.user.avatarUrl"
            alt=""
            class="size-full object-cover"
          />
          <template v-else>{{ session.account.value?.user.displayName.slice(0, 1) }}</template>
        </span>
        <div class="min-w-0">
          <DialogTitle>{{ t('shell.screenLock.locked') }}</DialogTitle>
          <DialogDescription class="mt-1 break-all">
            {{ session.account.value?.user.displayName }} ·
            {{ session.account.value?.user.username }}
          </DialogDescription>
        </div>
      </div>
      <form v-if="!isConfirmingExit" class="space-y-4" @submit.prevent="submitPassword">
        <div class="space-y-2">
          <Label for="unlock-password">{{ t('auth.changePassword.currentPassword') }}</Label>
          <InputGroup>
            <InputGroupInput
              id="unlock-password"
              v-model="password"
              name="password"
              autocomplete="current-password"
              :type="showPassword ? 'text' : 'password'"
              required
              :readonly="isVerifying"
              @update:model-value="failure = ''"
            />
            <InputGroupAddon align="inline-end"
              ><InputGroupButton
                type="button"
                size="icon-sm"
                :aria-label="
                  t(showPassword ? 'auth.login.hidePassword' : 'auth.login.showPassword')
                "
                @click="showPassword = !showPassword"
                ><component
                  :is="showPassword ? EyeOff : Eye"
                  aria-hidden="true" /></InputGroupButton
            ></InputGroupAddon>
          </InputGroup>
          <p v-if="failure" role="alert" class="text-sm text-destructive">{{ failure }}</p>
        </div>
        <Button
          type="submit"
          class="w-full"
          :disabled="!password || isVerifying"
          :aria-busy="isVerifying"
          ><LoaderCircle v-if="isVerifying" class="animate-spin" aria-hidden="true" />{{
            t('shell.screenLock.unlock')
          }}</Button
        >
        <Button
          type="button"
          class="w-full"
          variant="ghost"
          :disabled="isVerifying"
          @click="isConfirmingExit = true"
          >{{ t('shell.screenLock.switchAccount') }}</Button
        >
      </form>
      <div v-else class="space-y-3">
        <p class="text-sm text-muted-foreground">
          {{ t(exitBlocked ? 'auth.factors.unlockToFinish' : 'shell.screenLock.exitWarning') }}
        </p>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="isConfirmingExit = false">{{
            t('common.cancel')
          }}</Button>
          <Button variant="destructive" :disabled="exitBlocked" @click="session.logout()">{{
            t('nav.logout')
          }}</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
