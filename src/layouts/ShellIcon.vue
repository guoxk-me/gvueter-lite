<script setup lang="ts">
// AI modified: route icon names share the existing Lucide library without embedding SVG strings.
import {
  House,
  Blocks,
  FileText,
  Table2,
  Settings,
  UsersRound,
  ShieldCheck,
  MonitorSmartphone,
  ScrollText,
} from '@lucide/vue';
import type { ShellIcon } from '../router/routes';
defineProps<{ name: ShellIcon }>();
const icons = {
  home: House,
  components: Blocks,
  form: FileText,
  table: Table2,
  settings: Settings,
  users: UsersRound,
  roles: ShieldCheck,
  sessions: MonitorSmartphone,
  'audit-logs': ScrollText,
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
