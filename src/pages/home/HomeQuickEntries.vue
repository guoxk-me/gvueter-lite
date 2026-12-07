<script lang="ts">
import type { RoutePermission } from '@/auth/permissions';
export interface QuickEntry {
  to: string;
  titleKey: string;
  descriptionKey?: string;
  icon: 'form' | 'table' | 'users' | 'roles' | 'components';
  permission?: RoutePermission;
}
</script>
<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { ArrowUpRight, Blocks, FileText, ShieldCheck, Table2, UsersRound } from '@lucide/vue';
import { useAppI18n } from '@/locales';
defineProps<{ entries: readonly QuickEntry[] }>();
const { t } = useAppI18n();
</script>

<template>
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
        v-for="item in entries"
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
</template>
