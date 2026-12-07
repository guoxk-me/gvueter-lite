<script setup lang="ts">
import { formatDateTime, summarizeUserAgent } from '@/utils';
import { computed, useTemplateRef } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowUpRight, Laptop, LogOut, Smartphone } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import RevokeSessionsDialog from '@/features/sessions/RevokeSessionsDialog.vue';
import { useAppI18n } from '@/locales';
import type { AuthSessionSummary } from '@/api/auth';

// AI modified: Use the dashboard query snapshot for both the session total and the device list.
const props = defineProps<{
  sessions: readonly AuthSessionSummary[];
  isPending: boolean;
  hasError: boolean;
  isFetching: boolean;
  isSuperAdmin: boolean;
}>();
const emit = defineEmits<{ retry: [] }>();
const { t } = useAppI18n();
const otherSessionsCount = computed(() => props.sessions.filter((item) => !item.current).length);

const revokeDialog = useTemplateRef<InstanceType<typeof RevokeSessionsDialog>>('revokeDialog');
const isMutating = computed(() => revokeDialog.value?.isBusy ?? false);

function isMobileAgent(ua: string): boolean {
  return /iphone|ipad|android|mobile/i.test(ua);
}
</script>

<template>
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
          :disabled="isMutating"
          @click="revokeDialog?.ask({ kind: 'others', count: otherSessionsCount })"
        >
          <LogOut :size="14" aria-hidden="true" />
          {{ t('pages.home.sessions.revokeOthers') }}
        </Button>
      </div>
    </div>

    <div v-if="isPending" class="space-y-2.5">
      <Skeleton class="h-14 w-full rounded-lg" />
      <Skeleton class="h-14 w-full rounded-lg" />
    </div>

    <div
      v-else-if="hasError"
      role="alert"
      class="flex items-center justify-center gap-2 p-4 text-sm"
    >
      {{ t('form.loadFailed') }}
      <Button size="sm" variant="outline" :disabled="isFetching" @click="emit('retry')">{{
        t('common.retry')
      }}</Button>
    </div>
    <div v-else-if="sessions.length === 0" class="py-6 text-center text-xs text-muted-foreground">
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
                {{ summarizeUserAgent(item.userAgent, t('pages.home.sessions.unknownDevice')) }}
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
                  lastActive: formatDateTime(item.lastActiveAt || undefined, undefined, 'compact'),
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
  </section>
  <RevokeSessionsDialog ref="revokeDialog" />
</template>
