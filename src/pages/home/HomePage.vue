<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import DashboardCharts from './DashboardCharts.vue';
import { pageRoutes } from '@/router/routes';
import { RouterLink } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import {
  ArrowUpRight,
  Blocks,
  FileText,
  KeyRound,
  Laptop,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Table2,
  UserCheck,
  UsersRound,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { usePageRefresh } from '@/composables/use-tab-lifecycle';
import { useQueryRuntime } from '@/query/runtime';
import { listAuthSessions, revokeAuthSession, revokeOtherAuthSessions } from '@/api/auth';
import { listUsers } from '@/api/users';
import { listRoles } from '@/api/roles';
import type { RoutePermission } from '@/auth/permissions';

interface QuickEntry {
  to: string;
  titleKey: string;
  descriptionKey?: string;
  icon: 'form' | 'table' | 'users' | 'roles' | 'components';
  permission?: RoutePermission;
}

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();

const account = computed(() => session.account.value);
const user = computed(() => account.value?.user ?? null);
const isSuperAdmin = computed(() => Boolean(user.value?.isSuperAdmin));
const authContextKey = computed(() => runtime.identity.value?.context ?? '');

const greetingKey = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return 'pages.home.greetingMorning';
  if (hour < 18) return 'pages.home.greetingAfternoon';
  return 'pages.home.greetingEvening';
});

const sessionsQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dashboard-sessions']),
  queryFn: ({ signal }) => listAuthSessions(signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const usersSummaryQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dashboard-users-total']),
  queryFn: ({ signal }) => listUsers({ page: 1, pageSize: 1 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && isSuperAdmin.value),
});

const enabledUsersSummaryQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dashboard-users-enabled']),
  queryFn: ({ signal }) => listUsers({ enabledOnly: true, page: 1, pageSize: 1 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && isSuperAdmin.value),
});

const rolesSummaryQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dashboard-roles-total']),
  queryFn: ({ signal }) => listRoles({ page: 1, pageSize: 1 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && isSuperAdmin.value),
});

const allQuickEntries: readonly QuickEntry[] = [
  ...pageRoutes
    .filter((page) =>
      ['charts', 'settings', 'departments', 'dicts', 'announcements', 'files'].includes(page.name),
    )
    .map((page) => ({
      to: page.path,
      titleKey: page.meta.titleKey,
      icon: 'components' as const,
      permission: page.meta.permission,
    })),
  {
    to: '/system/users',
    titleKey: 'nav.pages.users',
    descriptionKey: 'pages.home.shortcuts.usersDesc',
    icon: 'users',
    permission: { superAdminOnly: true },
  },
  {
    to: '/system/roles',
    titleKey: 'nav.pages.roles',
    descriptionKey: 'pages.home.shortcuts.rolesDesc',
    icon: 'roles',
    permission: { superAdminOnly: true },
  },
  {
    to: '/components/forms',
    titleKey: 'nav.pages.forms',
    descriptionKey: 'pages.home.shortcuts.formsDesc',
    icon: 'form',
    permission: { action: 'read', subject: 'Components' },
  },
  {
    to: '/components/extended-forms',
    titleKey: 'nav.pages.extended-forms',
    descriptionKey: 'pages.home.shortcuts.extendedFormsDesc',
    icon: 'components',
    permission: { action: 'read', subject: 'Components' },
  },
  {
    to: '/components/tables',
    titleKey: 'nav.pages.tables',
    descriptionKey: 'pages.home.shortcuts.tablesDesc',
    icon: 'table',
    permission: { action: 'read', subject: 'Components' },
  },
  {
    to: '/components/complex-forms',
    titleKey: 'nav.pages.complex-forms',
    descriptionKey: 'pages.home.shortcuts.complexFormsDesc',
    icon: 'form',
    permission: { action: 'read', subject: 'Components' },
  },
];

const visibleQuickEntries = computed(() =>
  allQuickEntries.filter((entry) => session.can(entry.permission)),
);

const sessions = computed(() => sessionsQuery.data.value?.records ?? []);
const otherSessionsCount = computed(() => sessions.value.filter((item) => !item.current).length);

const revokingId = shallowRef<string | null>(null);
const revokingOthers = shallowRef(false);
const confirmRevokeOthersOpen = shallowRef(false);
const pendingRevokeSessionId = shallowRef<string | null>(null);

function formatDateTime(value: string | number | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isMobileAgent(ua: string): boolean {
  return /iphone|ipad|android|mobile/i.test(ua);
}

function summarizeUserAgent(ua: string): string {
  if (!ua) return t('pages.home.sessions.unknownDevice');
  const os = /mac os x/i.test(ua)
    ? 'macOS'
    : /windows/i.test(ua)
      ? 'Windows'
      : /iphone|ipad/i.test(ua)
        ? 'iOS'
        : /android/i.test(ua)
          ? 'Android'
          : /linux/i.test(ua)
            ? 'Linux'
            : '';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome\//i.test(ua)
      ? 'Chrome'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /safari\//i.test(ua)
          ? 'Safari'
          : '';
  const parts = [os, browser].filter(Boolean);
  return parts.length ? parts.join(' · ') : ua.slice(0, 48);
}

async function refreshDashboard() {
  const ctx = authContextKey.value;
  await Promise.all(
    ['dashboard-sessions', 'dashboard-overview'].map((key) =>
      runtime.client.invalidateQueries({ queryKey: [ctx, key] }),
    ),
  );
  if (isSuperAdmin.value) {
    await Promise.all([
      runtime.client.invalidateQueries({ queryKey: [ctx, 'dashboard-users-total'] }),
      runtime.client.invalidateQueries({ queryKey: [ctx, 'dashboard-users-enabled'] }),
      runtime.client.invalidateQueries({ queryKey: [ctx, 'dashboard-roles-total'] }),
    ]);
  }
}

usePageRefresh(refreshDashboard);

async function confirmRevokeSingle() {
  const id = pendingRevokeSessionId.value;
  if (!id) return;
  revokingId.value = id;
  try {
    await revokeAuthSession(id);
    pendingRevokeSessionId.value = null;
    await runtime.client.invalidateQueries({
      queryKey: [authContextKey.value, 'dashboard-sessions'],
    });
    toast.success(t('pages.home.sessions.revokedSingle'));
  } finally {
    revokingId.value = null;
  }
}

async function confirmRevokeOthers() {
  revokingOthers.value = true;
  try {
    const result = await revokeOtherAuthSessions();
    confirmRevokeOthersOpen.value = false;
    await runtime.client.invalidateQueries({
      queryKey: [authContextKey.value, 'dashboard-sessions'],
    });
    toast.success(t('pages.home.sessions.revokedOthers', { count: result.revokedCount }));
  } finally {
    revokingOthers.value = false;
  }
}
</script>

<template>
  <div class="mx-auto flex w-full min-w-0 max-w-[1440px] flex-1 flex-col gap-5 pb-6">
    <!-- Hero welcome banner -->
    <section
      class="flex flex-col justify-between gap-4 rounded-xl border border-border/60 bg-card p-5 sm:flex-row sm:items-center sm:p-6"
      :aria-label="t('pages.home.welcomeRegion')"
    >
      <div class="min-w-0 space-y-1.5">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            {{ t(greetingKey, { name: user?.displayName ?? '' }) }}
          </h2>
          <Badge :variant="isSuperAdmin ? 'default' : 'secondary'" class="gap-1">
            <ShieldCheck v-if="isSuperAdmin" :size="12" aria-hidden="true" />
            {{ user?.roleName }} </Badge
          ><Badge variant="outline">{{ t('scope.' + (user?.dataScope ?? 'all')) }}</Badge>
        </div>
        <p class="text-[13px] leading-5 text-muted-foreground">
          {{ t('pages.home.subtitle') }}
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          :disabled="sessionsQuery.isFetching.value"
          @click="refreshDashboard"
        >
          <RefreshCw
            :size="14"
            :class="sessionsQuery.isFetching.value && 'animate-spin'"
            aria-hidden="true"
          />
          {{ t('pages.home.refresh') }}
        </Button>
        <Button v-if="isSuperAdmin" as-child size="sm">
          <RouterLink to="/system/users">
            <UsersRound :size="14" aria-hidden="true" />
            {{ t('nav.pages.users') }}
          </RouterLink>
        </Button>
      </div>
    </section>

    <!-- KPI summary grid -->
    <section
      class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      :aria-label="t('pages.home.metricsRegion')"
    >
      <template v-if="isSuperAdmin">
        <div class="rounded-xl border border-border/60 bg-card p-5">
          <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{{ t('pages.home.metrics.totalUsers') }}</span>
            <UsersRound :size="16" class="text-muted-foreground/80" aria-hidden="true" />
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <Skeleton v-if="usersSummaryQuery.isPending.value" class="h-8 w-16" />
            <span v-else class="text-2xl font-semibold tabular-nums text-foreground">
              {{ usersSummaryQuery.data.value?.total ?? 0 }}
            </span>
            <span class="text-xs text-muted-foreground">{{
              t('pages.home.metrics.usersUnit')
            }}</span>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground">
            {{ t('pages.home.metrics.totalUsersHint') }}
          </p>
        </div>

        <div class="rounded-xl border border-border/60 bg-card p-5">
          <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{{ t('pages.home.metrics.enabledUsers') }}</span>
            <UserCheck
              :size="16"
              class="text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <Skeleton v-if="enabledUsersSummaryQuery.isPending.value" class="h-8 w-16" />
            <span v-else class="text-2xl font-semibold tabular-nums text-foreground">
              {{ enabledUsersSummaryQuery.data.value?.total ?? 0 }}
            </span>
            <span class="text-xs text-muted-foreground">{{
              t('pages.home.metrics.enabledUnit')
            }}</span>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground">
            {{ t('pages.home.metrics.enabledUsersHint') }}
          </p>
        </div>

        <div class="rounded-xl border border-border/60 bg-card p-5">
          <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{{ t('pages.home.metrics.totalRoles') }}</span>
            <ShieldCheck :size="16" class="text-muted-foreground/80" aria-hidden="true" />
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <Skeleton v-if="rolesSummaryQuery.isPending.value" class="h-8 w-16" />
            <span v-else class="text-2xl font-semibold tabular-nums text-foreground">
              {{ rolesSummaryQuery.data.value?.total ?? 0 }}
            </span>
            <span class="text-xs text-muted-foreground">{{
              t('pages.home.metrics.rolesUnit')
            }}</span>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground">
            {{ t('pages.home.metrics.totalRolesHint') }}
          </p>
        </div>
      </template>

      <template v-else>
        <div class="rounded-xl border border-border/60 bg-card p-5">
          <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{{ t('pages.home.metrics.accessibleModules') }}</span>
            <Blocks :size="16" class="text-muted-foreground/80" aria-hidden="true" />
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span class="text-2xl font-semibold tabular-nums text-foreground">
              {{ visibleQuickEntries.length }}
            </span>
            <span class="text-xs text-muted-foreground">{{
              t('pages.home.metrics.modulesUnit')
            }}</span>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground">
            {{ t('pages.home.metrics.accessibleModulesHint') }}
          </p>
        </div>

        <div class="rounded-xl border border-border/60 bg-card p-5">
          <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{{ t('pages.home.metrics.grantedPermissions') }}</span>
            <KeyRound :size="16" class="text-muted-foreground/80" aria-hidden="true" />
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span class="text-2xl font-semibold tabular-nums text-foreground">
              {{ user?.permissions.length ?? 0 }}
            </span>
            <span class="text-xs text-muted-foreground">{{
              t('pages.home.metrics.permissionsUnit')
            }}</span>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground">
            {{ t('pages.home.metrics.grantedPermissionsHint') }}
          </p>
        </div>

        <div class="rounded-xl border border-border/60 bg-card p-5">
          <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{{ t('pages.home.metrics.securityStatus') }}</span>
            <ShieldCheck
              :size="16"
              class="text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span class="text-2xl font-semibold text-foreground">
              {{
                account?.mustChangePassword
                  ? t('pages.home.metrics.securityActionNeeded')
                  : t('pages.home.metrics.securityHealthy')
              }}
            </span>
          </div>
          <p class="mt-1.5 text-xs text-muted-foreground">
            {{ t('pages.home.metrics.securityStatusHint') }}
          </p>
        </div>
      </template>

      <div class="rounded-xl border border-border/60 bg-card p-5">
        <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>{{ t('pages.home.metrics.activeSessions') }}</span>
          <MonitorSmartphone :size="16" class="text-muted-foreground/80" aria-hidden="true" />
        </div>
        <div class="mt-3 flex items-baseline gap-2">
          <Skeleton v-if="sessionsQuery.isPending.value" class="h-8 w-16" />
          <span v-else class="text-2xl font-semibold tabular-nums text-foreground">
            {{ sessionsQuery.data.value?.total ?? 0 }}
          </span>
          <span class="text-xs text-muted-foreground">{{
            t('pages.home.metrics.sessionsUnit')
          }}</span>
        </div>
        <p class="mt-1.5 text-xs text-muted-foreground">
          {{ t('pages.home.metrics.activeSessionsHint') }}
        </p>
      </div>
    </section>

    <DashboardCharts />
    <!-- Main 2-column content area -->
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div class="flex min-w-0 flex-col gap-5 lg:col-span-2">
        <!-- Quick navigation -->
        <section
          class="rounded-xl border border-border/60 bg-card p-5"
          :aria-label="t('pages.home.shortcuts.title')"
        >
          <div class="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-foreground">
                {{ t('pages.home.shortcuts.title') }}
              </h3>
              <p class="mt-0.5 text-xs text-muted-foreground">
                {{ t('pages.home.shortcuts.subtitle') }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <RouterLink
              v-for="item in visibleQuickEntries"
              :key="item.to"
              :to="item.to"
              class="group flex items-start gap-3 rounded-lg border border-border/60 bg-background/50 p-3.5 transition-colors hover:border-border hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
              >
                <UsersRound v-if="item.icon === 'users'" :size="17" aria-hidden="true" />
                <ShieldCheck v-else-if="item.icon === 'roles'" :size="17" aria-hidden="true" />
                <Table2 v-else-if="item.icon === 'table'" :size="17" aria-hidden="true" />
                <Blocks v-else-if="item.icon === 'components'" :size="17" aria-hidden="true" />
                <FileText v-else :size="17" aria-hidden="true" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-[13px] font-medium text-foreground">
                    {{ t(item.titleKey) }}
                  </span>
                  <ArrowUpRight
                    :size="14"
                    class="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                    aria-hidden="true"
                  />
                </div>
                <p
                  v-if="item.descriptionKey"
                  class="mt-1 line-clamp-2 text-xs leading-4 text-muted-foreground"
                >
                  {{ t(item.descriptionKey) }}
                </p>
              </div>
            </RouterLink>
          </div>
        </section>

        <!-- Active sessions / online devices -->
        <section
          class="rounded-xl border border-border/60 bg-card p-5"
          :aria-label="t('pages.home.sessions.title')"
        >
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-foreground">
                {{ t('pages.home.sessions.title') }}
              </h3>
              <p class="mt-0.5 text-xs text-muted-foreground">
                {{ t('pages.home.sessions.subtitle') }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <Button v-if="isSuperAdmin" as-child variant="ghost" size="sm">
                <RouterLink to="/system/sessions">
                  {{ t('pages.home.sessions.manageAll') }}
                  <ArrowUpRight :size="14" aria-hidden="true" />
                </RouterLink>
              </Button>
              <Button
                v-if="otherSessionsCount > 0"
                variant="outline"
                size="sm"
                :disabled="revokingOthers"
                @click="confirmRevokeOthersOpen = true"
              >
                <LogOut :size="14" aria-hidden="true" />
                {{ t('pages.home.sessions.revokeOthers') }}
              </Button>
            </div>
          </div>

          <div v-if="sessionsQuery.isPending.value" class="space-y-2.5">
            <Skeleton class="h-14 w-full rounded-lg" />
            <Skeleton class="h-14 w-full rounded-lg" />
          </div>

          <div
            v-else-if="sessions.length === 0"
            class="py-6 text-center text-xs text-muted-foreground"
          >
            {{ t('pages.home.sessions.empty') }}
          </div>

          <ul v-else class="divide-y divide-border/60 rounded-lg border border-border/60">
            <li
              v-for="item in sessions"
              :key="item.id"
              class="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
            >
              <div class="flex min-w-0 items-start gap-3">
                <span
                  class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                >
                  <Smartphone v-if="isMobileAgent(item.userAgent)" :size="17" aria-hidden="true" />
                  <Laptop v-else :size="17" aria-hidden="true" />
                </span>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="truncate text-[13px] font-medium text-foreground">
                      {{ summarizeUserAgent(item.userAgent) }}
                    </span>
                    <Badge v-if="item.current" variant="default" class="text-[11px]">
                      {{ t('pages.home.sessions.currentBadge') }}
                    </Badge>
                    <Badge v-if="item.remember" variant="outline" class="text-[11px]">
                      {{ t('pages.home.sessions.rememberBadge') }}
                    </Badge>
                  </div>
                  <p class="mt-1 text-xs text-muted-foreground">
                    {{
                      t('pages.home.sessions.meta', {
                        ip: item.ipAddress || '—',
                        lastActive: formatDateTime(item.lastActiveAt),
                      })
                    }}
                  </p>
                </div>
              </div>

              <Button
                v-if="!item.current"
                variant="ghost"
                size="sm"
                class="shrink-0 self-end text-destructive hover:text-destructive sm:self-center"
                :disabled="revokingId === item.id"
                @click="pendingRevokeSessionId = item.id"
              >
                {{ t('pages.home.sessions.revokeOne') }}
              </Button>
            </li>
          </ul>
        </section>
      </div>

      <!-- Right column: Account & security summary -->
      <aside class="flex min-w-0 flex-col gap-5">
        <section
          class="rounded-xl border border-border/60 bg-card p-5"
          :aria-label="t('pages.home.account.title')"
        >
          <h3 class="text-sm font-semibold text-foreground">
            {{ t('pages.home.account.title') }}
          </h3>
          <p class="mt-0.5 text-xs text-muted-foreground">
            {{ t('pages.home.account.subtitle') }}
          </p>

          <Separator class="my-4" />

          <dl class="space-y-3 text-[13px]">
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted-foreground">{{ t('pages.home.account.username') }}</dt>
              <dd class="truncate font-mono text-xs text-foreground">
                {{ user?.username ?? '—' }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted-foreground">{{ t('pages.home.account.email') }}</dt>
              <dd class="truncate text-xs text-foreground">{{ user?.email || '—' }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted-foreground">{{ t('pages.home.account.roleCode') }}</dt>
              <dd class="truncate font-mono text-xs text-foreground">
                {{ user?.roleCode ?? '—' }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted-foreground">{{ t('pages.home.account.sessionExpires') }}</dt>
              <dd class="truncate text-xs text-foreground">
                {{ formatDateTime(account?.expiresAt) }}
              </dd>
            </div>
          </dl>

          <Separator class="my-4" />

          <div class="space-y-2">
            <p class="text-xs font-medium text-muted-foreground">
              {{ t('pages.home.account.permissionsTitle') }}
            </p>
            <div class="flex flex-wrap gap-1.5">
              <Badge v-if="isSuperAdmin" variant="default" class="text-[11px]">
                {{ t('pages.system.roles.allPermissions') }}
              </Badge>
              <template v-else-if="user?.permissions.length">
                <Badge
                  v-for="grant in user.permissions"
                  :key="`${grant.action}:${grant.subject}`"
                  variant="outline"
                  class="font-mono text-[11px]"
                >
                  {{ `${grant.action}:${grant.subject}` }}
                </Badge>
              </template>
              <span v-else class="text-xs text-muted-foreground">
                {{ t('pages.system.roles.noPermissions') }}
              </span>
            </div>
          </div>
        </section>
      </aside>
    </div>

    <!-- Revoke single session confirmation -->
    <AlertDialog
      :open="pendingRevokeSessionId !== null"
      @update:open="(open) => !open && (pendingRevokeSessionId = null)"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('pages.home.sessions.confirmSingleTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>
            {{ t('pages.home.sessions.confirmSingleDescription') }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" @click="confirmRevokeSingle">
            {{ t('pages.home.sessions.revokeOne') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Revoke all other sessions confirmation -->
    <AlertDialog v-model:open="confirmRevokeOthersOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('pages.home.sessions.confirmOthersTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>
            {{ t('pages.home.sessions.confirmOthersDescription', { count: otherSessionsCount }) }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ t('common.cancel') }}</AlertDialogCancel>
          <AlertDialogAction @click="confirmRevokeOthers">
            {{ t('pages.home.sessions.revokeOthers') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
