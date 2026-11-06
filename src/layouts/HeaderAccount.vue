<script setup lang="ts">
import { ChevronDown, UserRound, LogOut } from '@lucide/vue';
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent } from 'reka-ui';
import { useSession } from '../auth/session';
// AI modified: account presentation and logout consume the same verified session as the route gate.
const session = useSession();
const user = computed(() => session.account.value?.user);
</script>

<template>
  <PopoverRoot>
    <PopoverTrigger as-child>
      <button
        type="button"
        :aria-label="`个人信息：${user?.displayName}`"
        class="group flex h-10 items-center gap-2.5 rounded-lg px-2 text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted"
      >
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-full border border-violet-200/60 bg-accent text-primary"
        >
          <UserRound :size="18" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <span class="max-w-28 truncate text-[13px] font-medium">{{ user?.displayName }}</span>
        <ChevronDown
          :size="14"
          class="ml-1 text-stone-500 transition-transform duration-150 motion-reduce:transition-none group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
      </button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        align="end"
        :side-offset="10"
        aria-label="个人信息"
        class="shell-theme shell-popover z-50 w-60 rounded-[10px] border border-border bg-popover p-4 text-popover-foreground shadow-[0_6px_20px_-6px_#1c19171f] outline-none"
      >
        <div class="flex items-center gap-3">
          <span
            class="flex size-10 items-center justify-center rounded-full bg-accent text-primary"
          >
            <UserRound :size="22" :stroke-width="1.65" aria-hidden="true" />
          </span>
          <div>
            <p class="truncate text-sm font-medium">{{ user?.displayName }}</p>
            <p class="mt-1 text-xs text-stone-500">{{ user?.roleName }}</p>
          </div>
        </div>
        <div class="mt-4 border-t border-border/70 pt-2">
          <button
            type="button"
            class="flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            @click="session.logout()"
          >
            <LogOut :size="16" aria-hidden="true" />退出登录
          </button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
