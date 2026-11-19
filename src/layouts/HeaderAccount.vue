<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef, watch } from 'vue';

import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

import { ChevronDown, UserRound, LogOut } from '@lucide/vue';
import { useSession } from '../auth/session';
const props = defineProps<{ isModalOpen: boolean }>();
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
        :aria-label="`个人信息：${user?.displayName}`"
        class="group flex h-10 items-center gap-2.5 rounded-lg px-2 text-foreground outline-none transition-colors hover:bg-muted active:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted motion-reduce:transition-none"
      >
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-full border border-violet-200/60 bg-accent text-primary"
        >
          <UserRound :size="18" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <!-- AI modified: compact widths keep account access through its named avatar without crowding the page title. -->
        <span class="hidden max-w-28 truncate text-[13px] font-medium lg:inline">{{
          user?.displayName
        }}</span>
        <ChevronDown
          :size="14"
          class="ml-1 hidden text-stone-500 transition-transform duration-150 motion-reduce:transition-none group-data-[state=open]:rotate-180 lg:block"
          aria-hidden="true"
        />
      </Button>
    </PopoverTrigger>

    <PopoverContent
      @close-auto-focus="restoreAccountFocus"
      align="end"
      :side-offset="10"
      aria-label="个人信息"
      class="shell-theme shell-popover max-h-[var(--reka-popover-content-available-height)] w-60 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[10px] border border-border bg-popover p-4 text-popover-foreground shadow-[0_6px_20px_-6px_#1c19171f] outline-none"
    >
      <!-- AI modified: wrap full account labels inside a bounded panel without squeezing the avatar. -->
      <div class="flex items-start gap-3">
        <span
          class="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary"
        >
          <UserRound :size="22" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p class="text-sm font-medium">{{ user?.displayName }}</p>
          <p class="mt-1 text-xs text-stone-500">{{ user?.roleName }}</p>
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
          <LogOut :size="16" aria-hidden="true" />退出登录
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
