<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef, watch } from 'vue';

import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

import { ChevronsUpDown, UserRound, LogOut } from '@lucide/vue';
import { useSession } from '../auth/session';
import { useAppI18n } from '../locales';
const props = defineProps<{ isModalOpen: boolean; collapsed?: boolean }>();
const { t } = useAppI18n();
const isOpen = shallowRef(false);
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
const user = computed(() => session.account.value?.user);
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
          class="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
        >
          <UserRound :size="17" :stroke-width="1.65" aria-hidden="true" />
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
          class="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
        >
          <UserRound :size="22" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p class="text-sm font-medium">{{ user?.displayName }}</p>
          <p class="mt-1 text-xs text-muted-foreground">{{ user?.roleName }}</p>
        </div>
      </div>
      <!-- AI modified: make the account action match mobile touch targets and provide press feedback. -->
      <div class="mt-4 border-t border-border/70 pt-2">
        <Button
          variant="ghost"
          type="button"
          class="flex h-11 w-full justify-start items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground active:bg-accent active:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 motion-reduce:transition-none"
          @click="session.logout()"
        >
          <LogOut :size="16" aria-hidden="true" />{{ t('nav.logout') }}
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
