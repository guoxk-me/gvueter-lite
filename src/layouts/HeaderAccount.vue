<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, defineAsyncComponent, inject, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

import {
  ChevronsUpDown,
  KeyRound,
  LogOut,
  LockKeyhole,
  MonitorSmartphone,
  UserPen,
  UserRound,
} from '@lucide/vue';
import { useSession } from '../auth/session';
import { useAppI18n } from '../locales';
import { requestScreenLockKey, requestWorkspaceLogoutKey } from './use-shell-navigation';
// AI modified: keep a dialog mounted after its first use so its exit animation can finish.
const ChangePasswordDialog = defineAsyncComponent(() => import('./ChangePasswordDialog.vue'));
const MySessionsDialog = defineAsyncComponent(() => import('./MySessionsDialog.vue'));
const hasOpenedPassword = shallowRef(false);
const hasOpenedSessions = shallowRef(false);

const props = defineProps<{ isModalOpen: boolean; collapsed?: boolean }>();
const router = useRouter();
const { t } = useAppI18n();
const isOpen = shallowRef(false);
const passwordOpen = shallowRef(false);
const sessionsOpen = shallowRef(false);
let isHandingOffFocus = false;
// AI modified: dismiss the account popover when a shell modal takes over, without stealing its focus on exit.
watch(
  () => props.isModalOpen,
  (isModalOpen) => {
    if (isModalOpen && isOpen.value) {
      isHandingOffFocus = true;
      isOpen.value = false;
    }
  },
  { flush: 'sync' },
);
function restoreAccountFocus(event: Event) {
  if (isHandingOffFocus) event.preventDefault();
  isHandingOffFocus = false;
}
// AI modified: account presentation and logout consume the same verified session as the route gate.
const session = useSession();
const lockScreen = inject(requestScreenLockKey);
function requestLock() {
  isHandingOffFocus = true;
  isOpen.value = false;
  lockScreen?.();
}
const requestLogout = inject(requestWorkspaceLogoutKey, session.logout);
async function leaveWorkspace() {
  isHandingOffFocus = true;
  isOpen.value = false;
  await requestLogout();
}
const user = computed(() => session.account.value?.user);

function openPasswordDialog() {
  isHandingOffFocus = true;
  isOpen.value = false;
  hasOpenedPassword.value = true;
  passwordOpen.value = true;
}

function openSessionsDialog() {
  isHandingOffFocus = true;
  isOpen.value = false;
  hasOpenedSessions.value = true;
  sessionsOpen.value = true;
}
</script>

<template>
  <!-- AI modified: shared shadcn-vue controls preserve the shell interaction contract. -->
  <Popover v-model:open="isOpen">
    <PopoverTrigger as-child>
      <Button
        variant="ghost"
        type="button"
        :aria-label="t('nav.accountTriggerLabel', { name: user?.displayName ?? '' })"
        class="shell-account-trigger group flex h-12 w-full items-center gap-2.5 overflow-hidden rounded-xl border border-transparent px-2 text-left text-foreground outline-none transition-[padding,background-color] duration-220 ease-[cubic-bezier(0.2,0,0,1)] hover:bg-foreground/[0.04] active:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent/70 motion-reduce:transition-none"
      >
        <span
          class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-accent-foreground"
        >
          <img
            v-if="user?.avatarUrl"
            :src="user.avatarUrl"
            :alt="user.displayName"
            class="size-full object-cover"
          />
          <UserRound v-else :size="17" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <!-- AI modified: sidebar footer displays both user name and role when expanded, and fades cleanly when collapsed. -->
        <span
          :aria-hidden="collapsed"
          class="shell-menu-label flex min-w-0 flex-1 items-center gap-1.5"
          :class="collapsed && 'hidden'"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[13px] font-medium leading-tight text-foreground">{{
              user?.displayName
            }}</span>
            <span class="mt-0.5 block truncate text-[11px] leading-tight text-muted-foreground">{{
              user?.roleName
            }}</span>
          </span>
          <ChevronsUpDown
            :size="14"
            class="shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
            aria-hidden="true"
          />
        </span>
      </Button>
    </PopoverTrigger>

    <PopoverContent
      @close-auto-focus="restoreAccountFocus"
      :side="collapsed ? 'right' : 'top'"
      align="start"
      :side-offset="10"
      :collision-padding="12"
      :aria-label="t('nav.accountLabel')"
      class="shell-theme shell-popover max-h-[var(--reka-popover-content-available-height)] w-60 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-border/60 bg-popover p-4 text-popover-foreground shadow-[var(--shell-shadow-popover)] outline-none"
    >
      <!-- AI modified: wrap full account labels inside a bounded panel without squeezing the avatar. -->
      <div class="flex items-start gap-3">
        <span
          class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-accent-foreground"
        >
          <img
            v-if="user?.avatarUrl"
            :src="user.avatarUrl"
            :alt="user.displayName"
            class="size-full object-cover"
          />
          <UserRound v-else :size="22" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p class="text-sm font-medium">{{ user?.displayName }}</p>
          <p class="mt-1 text-xs text-muted-foreground">{{ user?.roleName }}</p>
        </div>
      </div>
      <!-- AI modified: make the account action match mobile touch targets and provide press feedback. -->
      <div class="mt-4 flex flex-col gap-0.5 border-t border-border/70 pt-2">
        <Button
          variant="ghost"
          type="button"
          class="flex h-11 w-full justify-start items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground active:bg-accent active:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 motion-reduce:transition-none"
          @click="
            isOpen = false;
            void router.push('/profile');
          "
        >
          <UserPen :size="16" aria-hidden="true" />{{ t('nav.profile') }}
        </Button>
        <Button
          variant="ghost"
          type="button"
          class="flex h-11 w-full justify-start items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground active:bg-accent active:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 motion-reduce:transition-none"
          @click="openPasswordDialog"
        >
          <KeyRound :size="16" aria-hidden="true" />{{ t('nav.changePassword') }}
        </Button>
        <Button
          variant="ghost"
          type="button"
          class="flex h-11 w-full justify-start items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground active:bg-accent active:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 motion-reduce:transition-none"
          @click="openSessionsDialog"
        >
          <MonitorSmartphone :size="16" aria-hidden="true" />{{ t('nav.sessions') }}
        </Button>
        <Button
          variant="ghost"
          type="button"
          class="flex h-11 w-full justify-start items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground active:bg-accent active:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 motion-reduce:transition-none"
          @click="requestLock"
        >
          <LockKeyhole :size="16" aria-hidden="true" />{{ t('shell.tools.lock') }}
        </Button>
        <Button
          variant="ghost"
          type="button"
          class="flex h-11 w-full justify-start items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground active:bg-accent active:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 motion-reduce:transition-none"
          @click="leaveWorkspace"
        >
          <LogOut :size="16" aria-hidden="true" />{{ t('nav.logout') }}
        </Button>
      </div>
    </PopoverContent>
  </Popover>

  <ChangePasswordDialog v-if="hasOpenedPassword" v-model:open="passwordOpen" />
  <MySessionsDialog v-if="hasOpenedSessions" v-model:open="sessionsOpen" />
</template>
