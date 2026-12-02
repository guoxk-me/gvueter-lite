<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { Laptop, LogOut, RefreshCw, Smartphone } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import RevokeSessionsDialog from '@/features/sessions/RevokeSessionsDialog.vue';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import { listAuthSessions } from '@/api/auth';

const open = defineModel<boolean>('open', { required: true });

const { t } = useAppI18n();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');

const sessionsQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dashboard-sessions']),
  queryFn: ({ signal }) => listAuthSessions(signal),
  enabled: computed(() => open.value && Boolean(authContextKey.value)),
});

const sessions = computed(() => sessionsQuery.data.value?.records ?? []);
const otherSessionsCount = computed(() => sessions.value.filter((item) => !item.current).length);

const revokeDialog = useTemplateRef<InstanceType<typeof RevokeSessionsDialog>>('revokeDialog');
const isMutating = computed(() => revokeDialog.value?.isBusy ?? false);

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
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

async function invalidateSessions() {
  await runtime.client.invalidateQueries({
    queryKey: [authContextKey.value, 'dashboard-sessions'],
  });
}
</script>

<template>
  <Dialog :open="open" @update:open="(next) => !isMutating && (open = next)">
    <DialogContent
      :show-close-button="!isMutating"
      class="flex max-h-[85dvh] flex-col gap-4 sm:max-w-xl"
    >
      <DialogHeader>
        <div class="flex items-center justify-between gap-2 pr-6">
          <DialogTitle>{{ t('auth.sessions.title') }}</DialogTitle>
          <Button
            variant="ghost"
            size="sm"
            :disabled="sessionsQuery.isFetching.value"
            @click="invalidateSessions"
          >
            <RefreshCw
              :size="14"
              :class="sessionsQuery.isFetching.value && 'animate-spin'"
              aria-hidden="true"
            />
            {{ t('pages.home.refresh') }}
          </Button>
        </div>
        <DialogDescription>{{ t('auth.sessions.description') }}</DialogDescription>
      </DialogHeader>

      <div class="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
        <div v-if="sessionsQuery.isPending.value" class="space-y-2.5">
          <Skeleton class="h-16 w-full rounded-lg" />
          <Skeleton class="h-16 w-full rounded-lg" />
        </div>

        <div
          v-else-if="sessionsQuery.isError.value"
          role="alert"
          class="flex items-center justify-center gap-2 p-4 text-sm"
        >
          {{ t('form.loadFailed') }}
          <Button
            size="sm"
            variant="outline"
            :disabled="sessionsQuery.isFetching.value"
            @click="sessionsQuery.refetch()"
            >{{ t('common.retry') }}</Button
          >
        </div>
        <div v-else-if="!sessions.length" class="py-8 text-center text-xs text-muted-foreground">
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
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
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
                <p class="text-xs text-muted-foreground">
                  {{
                    t('auth.sessions.metaDetail', {
                      ip: item.ipAddress || '—',
                      createdAt: formatDateTime(item.createdAt),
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
              :disabled="isMutating"
              @click="revokeDialog?.ask({ kind: 'single', id: item.id })"
            >
              {{ t('pages.home.sessions.revokeOne') }}
            </Button>
          </li>
        </ul>
      </div>

      <DialogFooter class="flex-wrap justify-between gap-2 sm:justify-between">
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="otherSessionsCount > 0"
            variant="outline"
            size="sm"
            :disabled="isMutating"
            @click="revokeDialog?.ask({ kind: 'others', count: otherSessionsCount })"
          >
            <LogOut :size="14" aria-hidden="true" />
            {{ t('pages.home.sessions.revokeOthers') }}
          </Button>
          <Button
            v-if="sessions.length > 0"
            variant="destructive"
            size="sm"
            :disabled="isMutating"
            @click="revokeDialog?.ask({ kind: 'all' })"
          >
            {{ t('auth.sessions.revokeAll') }}
          </Button>
        </div>
        <Button variant="outline" size="sm" :disabled="isMutating" @click="open = false">
          {{ t('common.close') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <RevokeSessionsDialog ref="revokeDialog" @revoked-all="open = false" />
</template>
