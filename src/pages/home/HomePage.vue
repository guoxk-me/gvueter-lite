<script setup lang="ts">
import HomeQuickEntries, { type QuickEntry } from './HomeQuickEntries.vue';
import { PageContainer } from '@/components/layout';
import { formatDateTime } from '@/utils';
import { computed, shallowRef } from 'vue';
import { RouterLink } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { RefreshCw, ShieldCheck, UserCheck, UsersRound } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { usePageRefresh } from '@/composables/use-tab-lifecycle';
import { useQueryRuntime } from '@/query/runtime';
import { listUsers, usersQueryKeys } from '@/api/users';
import { listRoles, rolesQueryKeys } from '@/api/roles';

const { t, locale } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();

const account = computed(() => session.account.value);
const user = computed(() => account.value?.user ?? null);
const isSuperAdmin = computed(() => Boolean(user.value?.isSuperAdmin));
const authContextKey = computed(() => runtime.identity.value?.context ?? '');

const allQuickEntries: readonly QuickEntry[] = [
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
    to: '/profile',
    titleKey: 'nav.pages.profile',
    descriptionKey: 'pages.home.shortcuts.profileDesc',
    icon: 'profile',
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
    const keys = isSuperAdmin.value
      ? [
          usersQueryKeys.total(context),
          usersQueryKeys.total(context, true),
          rolesQueryKeys.total(context),
        ]
      : [];
    await Promise.all(keys.map((queryKey) => runtime.client.invalidateQueries({ queryKey })));
  } finally {
    isRefreshing.value = false;
  }
}

const hasMetricsError = computed(
  () =>
    isSuperAdmin.value &&
    (usersSummaryQuery.isError.value ||
      enabledUsersSummaryQuery.isError.value ||
      rolesSummaryQuery.isError.value),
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
          <Badge
            v-if="user?.roleName"
            :variant="isSuperAdmin ? 'default' : 'secondary'"
            class="gap-1"
          >
            <ShieldCheck v-if="isSuperAdmin" :size="12" aria-hidden="true" />
            {{ user.roleName }}
          </Badge>
        </div>
        <p class="text-[13px] leading-5 text-muted-foreground">
          {{ t('pages.home.subtitle') }}
        </p>
      </div>
      <div v-if="isSuperAdmin" class="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" :disabled="isRefreshing" @click="refreshDashboard">
          <RefreshCw
            :size="14"
            :class="isRefreshing && 'animate-spin motion-reduce:animate-none'"
            aria-hidden="true"
          />
          {{ t('pages.home.refresh') }}
        </Button>
        <Button as-child size="sm">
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
      v-if="isSuperAdmin"
      class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      :aria-label="t('pages.home.metricsRegion')"
    >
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
          <span class="text-xs text-muted-foreground">{{ t('pages.home.metrics.usersUnit') }}</span>
        </div>
        <p class="mt-1.5 text-xs text-muted-foreground">
          {{ t('pages.home.metrics.totalUsersHint') }}
        </p>
      </div>

      <div class="rounded-xl border border-border/60 bg-card p-5">
        <div class="flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>{{ t('pages.home.metrics.enabledUsers') }}</span>
          <UserCheck :size="16" class="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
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
          <span class="text-xs text-muted-foreground">{{ t('pages.home.metrics.rolesUnit') }}</span>
        </div>
        <p class="mt-1.5 text-xs text-muted-foreground">
          {{ t('pages.home.metrics.totalRolesHint') }}
        </p>
      </div>
    </section>

    <!-- Main 2-column content area -->
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div class="flex min-w-0 flex-col gap-5 lg:col-span-2">
        <HomeQuickEntries :entries="visibleQuickEntries" />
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
                {{ formatDateTime(account?.expiresAt || undefined, locale, 'compact') }}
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
