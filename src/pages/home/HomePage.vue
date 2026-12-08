<script setup lang="ts">
import { pageRoutes } from '@/router/page-meta';
import HomeUnreadNotices from './HomeUnreadNotices.vue';
import HomeQuickEntries, { type QuickEntry } from './HomeQuickEntries.vue';
import HomeSessionsCard from './HomeSessionsCard.vue';
import { dashboardQueryKeys } from '@/api/dashboard';
import { PageContainer } from '@/components/layout';
import { formatDateTime } from '@/utils';
import { computed, shallowRef } from 'vue';
import DashboardCharts from './DashboardCharts.vue';
import { RouterLink } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  Blocks,
  KeyRound,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UsersRound,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { usePageRefresh } from '@/composables/use-tab-lifecycle';
import { useQueryRuntime } from '@/query/runtime';
import { authQueryKeys, listAuthSessions } from '@/api/auth';
import { listUsers, usersQueryKeys } from '@/api/users';
import { listRoles, rolesQueryKeys } from '@/api/roles';

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();

const account = computed(() => session.account.value);
const user = computed(() => account.value?.user ?? null);
const isSuperAdmin = computed(() => Boolean(user.value?.isSuperAdmin));
const authContextKey = computed(() => runtime.identity.value?.context ?? '');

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

const greetingKey = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return 'pages.home.greetingMorning';
  if (hour < 18) return 'pages.home.greetingAfternoon';
  return 'pages.home.greetingEvening';
});

const sessionsQuery = useQuery({
  queryKey: computed(() => authQueryKeys.sessions(authContextKey.value)),
  queryFn: ({ signal }) => listAuthSessions(signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const usersSummaryQuery = useQuery({
  queryKey: computed(() => usersQueryKeys.total(authContextKey.value)),
  queryFn: ({ signal }) => listUsers({ page: 1, pageSize: 1 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && isSuperAdmin.value),
});

const enabledUsersSummaryQuery = useQuery({
  queryKey: computed(() => usersQueryKeys.total(authContextKey.value, true)),
  queryFn: ({ signal }) => listUsers({ enabledOnly: true, page: 1, pageSize: 1 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && isSuperAdmin.value),
});

const rolesSummaryQuery = useQuery({
  queryKey: computed(() => rolesQueryKeys.total(authContextKey.value)),
  queryFn: ({ signal }) => listRoles({ page: 1, pageSize: 1 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && isSuperAdmin.value),
});

// AI modified: the toolbar stays busy until all dashboard queries have settled.
const isRefreshing = shallowRef(false);
async function refreshDashboard() {
  if (isRefreshing.value) return;
  isRefreshing.value = true;
  try {
    const context = authContextKey.value;
    const keys = [
      authQueryKeys.sessions(context),
      dashboardQueryKeys.overview(context),
      ...(isSuperAdmin.value
        ? [
            usersQueryKeys.total(context),
            usersQueryKeys.total(context, true),
            rolesQueryKeys.total(context),
          ]
        : []),
    ];
    await Promise.all(keys.map((queryKey) => runtime.client.invalidateQueries({ queryKey })));
  } finally {
    isRefreshing.value = false;
  }
}

const hasMetricsError = computed(
  () =>
    sessionsQuery.isError.value ||
    (isSuperAdmin.value &&
      (usersSummaryQuery.isError.value ||
        enabledUsersSummaryQuery.isError.value ||
        rolesSummaryQuery.isError.value)),
);

usePageRefresh(refreshDashboard);
</script>

<template>
  <PageContainer layout="content" as="div" class="max-w-[1440px] flex-1 gap-5 pb-6">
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
          ><Badge variant="outline">{{
            t('pages.system.scope.' + (user?.dataScope ?? 'all'))
          }}</Badge>
        </div>
        <p class="text-[13px] leading-5 text-muted-foreground">
          {{ t('pages.home.subtitle') }}
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" :disabled="isRefreshing" @click="refreshDashboard">
          <RefreshCw :size="14" :class="isRefreshing && 'animate-spin'" aria-hidden="true" />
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

    <div
      v-if="hasMetricsError"
      role="alert"
      class="flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-2.5 text-xs text-destructive"
    >
      <span>{{ t('form.loadFailed') }}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        :disabled="isRefreshing"
        @click="refreshDashboard"
      >
        {{ t('common.retry') }}
      </Button>
    </div>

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
            <span
              v-else-if="usersSummaryQuery.isError.value"
              class="text-2xl"
              :title="t('form.loadFailed')"
              >—<span class="sr-only">{{ t('form.loadFailed') }}</span></span
            >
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
            <span
              v-else-if="enabledUsersSummaryQuery.isError.value"
              class="text-2xl"
              :title="t('form.loadFailed')"
              >—<span class="sr-only">{{ t('form.loadFailed') }}</span></span
            >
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
            <span
              v-else-if="rolesSummaryQuery.isError.value"
              class="text-2xl"
              :title="t('form.loadFailed')"
              >—<span class="sr-only">{{ t('form.loadFailed') }}</span></span
            >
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
          <span
            v-else-if="sessionsQuery.isError.value"
            class="text-2xl"
            :title="t('form.loadFailed')"
            >—<span class="sr-only">{{ t('form.loadFailed') }}</span></span
          >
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
        <HomeUnreadNotices />
        <HomeQuickEntries :entries="visibleQuickEntries" />
        <HomeSessionsCard
          :sessions="sessionsQuery.data.value?.records ?? []"
          :is-pending="sessionsQuery.isPending.value"
          :has-error="sessionsQuery.isError.value"
          :is-fetching="sessionsQuery.isFetching.value"
          :is-super-admin="isSuperAdmin"
          @retry="sessionsQuery.refetch()"
        />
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
                {{ formatDateTime(account?.expiresAt || undefined, undefined, 'compact') }}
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
  </PageContainer>
</template>
