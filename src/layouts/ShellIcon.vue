<script setup lang="ts">
// AI modified: route icon names share the existing Lucide library without embedding SVG strings.
import { House, UsersRound, ShieldCheck, UserRound, Settings, Table2 } from '@lucide/vue';
import type { ShellIcon } from '../router/page-meta';
defineProps<{ name: ShellIcon }>();
const icons = {
  home: House,
  users: UsersRound,
  roles: ShieldCheck,
  profile: UserRound,
  settings: Settings,
  table: Table2,
};
</script>
<template>
  <component
    :is="icons[name]"
    aria-hidden="true"
    :size="18"
    :stroke-width="1.65"
    class="shrink-0"
  />
</template>
