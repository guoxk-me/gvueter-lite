<script setup lang="ts">
// AI modified: route icon names share the existing Lucide library without embedding SVG strings.
import {
  ChartColumn,
  LayoutTemplate,
  CircleCheckBig,
  CircleX,
  TriangleAlert,
  Activity,
  ShieldAlert,
  Info,
  Scale,
  ExternalLink,
  CalendarClock,
  House,
  Blocks,
  FileText,
  Table2,
  Settings,
  UsersRound,
  ShieldCheck,
  MonitorSmartphone,
  ScrollText,
  BookOpenText,
  Bell,
  Megaphone,
  FolderOpen,
  Network,
  UserRound,
} from '@lucide/vue';
import type { ShellIcon } from '../router/page-meta';
defineProps<{ name: ShellIcon }>();
const icons = {
  charts: ChartColumn,
  pages: LayoutTemplate,
  'result-success': CircleCheckBig,
  'result-fail': CircleX,
  exception: TriangleAlert,
  monitor: Activity,
  'login-security': ShieldAlert,
  about: Info,
  license: Scale,
  external: ExternalLink,
  jobs: CalendarClock,
  home: House,
  components: Blocks,
  form: FileText,
  table: Table2,
  settings: Settings,
  users: UsersRound,
  roles: ShieldCheck,
  departments: Network,
  sessions: MonitorSmartphone,
  'audit-logs': ScrollText,
  dicts: BookOpenText,
  notifications: Bell,
  announcements: Megaphone,
  files: FolderOpen,
  profile: UserRound,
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
