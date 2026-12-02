<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { Bell, CheckCheck, ExternalLink, Inbox } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { useOverlayFocus } from './use-overlay-focus';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAppI18n } from '@/locales';
import { useNotificationStream } from '@/features/notifications/use-notification-stream';
import { useQueryRuntime } from '@/query/runtime';
import { listDictOptions, type DictOption } from '@/api/dicts';
import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  notificationQueryKeys,
  type NotificationItem,
} from '@/api/notifications';

const { t } = useAppI18n();
const router = useRouter();
const queryClient = useQueryClient();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const popoverOpen = shallowRef(false);
const activeTab = shallowRef<'all' | 'unread'>('all');
const markingAll = shallowRef(false);
// AI modified: retain the selected notification through the dialog exit animation.
const detailOpen = shallowRef(false);
const restoreDetailFocus = useOverlayFocus(
  detailOpen,
  'button[data-shell-trigger="notifications"]',
);
const activeDetail = shallowRef<NotificationItem | null>(null);

const isStreamConnected = useNotificationStream(
  runtime,
  import.meta.env.VITE_API_MODE === 'real' && import.meta.env.MODE !== 'mock-demo',
);
const unreadQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, ...notificationQueryKeys.unreadCount]),
  queryFn: ({ signal }) => getUnreadNotificationCount(signal),
  enabled: computed(() => Boolean(authContextKey.value)),
  refetchInterval: computed(() => (isStreamConnected.value ? false : 60_000)),
  refetchOnWindowFocus: true,
  staleTime: 15_000,
});

const noticeTypeDictQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dict-options', 'notice_type']),
  queryFn: ({ signal }) => listDictOptions('notice_type', signal),
  enabled: computed(() => Boolean(authContextKey.value)),
  staleTime: 5 * 60_000,
});

const listQuery = useQuery({
  queryKey: computed(() => [
    authContextKey.value,
    ...notificationQueryKeys.popover(activeTab.value),
  ]),
  queryFn: ({ signal }) =>
    listMyNotifications({ status: activeTab.value, page: 1, pageSize: 6 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && popoverOpen.value),
});

const unreadCount = computed(() => unreadQuery.data.value ?? 0);
const badgeText = computed(() => (unreadCount.value > 99 ? '99+' : String(unreadCount.value)));

const categoryMap = computed(() => {
  const map = new Map<string, DictOption>();
  for (const option of noticeTypeDictQuery.data.value ?? []) {
    map.set(option.value, option);
  }
  return map;
});

function getCategoryLabel(category: string): string {
  return categoryMap.value.get(category)?.label ?? category;
}

function getCategoryBadgeVariant(
  category: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  const color = categoryMap.value.get(category)?.color;
  if (color === 'destructive') return 'destructive';
  if (color === 'secondary') return 'secondary';
  if (color === 'outline') return 'outline';
  return 'default';
}

function getCategoryBadgeClass(category: string): string {
  const color = categoryMap.value.get(category)?.color;
  if (color === 'success') {
    return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300';
  }
  if (color === 'warning') {
    return 'border-amber-500/30 bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300';
  }
  return '';
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

async function invalidateNotificationQueries() {
  await queryClient.invalidateQueries({
    predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('notifications'),
  });
}

// The detail dialog takes focus as the notification popover closes.
let isOpeningDetail = false;
function restorePopoverFocus(event: Event) {
  if (isOpeningDetail) event.preventDefault();
  isOpeningDetail = false;
}

const inFlightReadIds = new Set<string>();
async function handleSelectItem(item: NotificationItem) {
  activeDetail.value = item;
  isOpeningDetail = true;
  detailOpen.value = true;
  popoverOpen.value = false;
  if (!item.isRead && !inFlightReadIds.has(item.id)) {
    inFlightReadIds.add(item.id);
    const generation = runtime.generation.value;
    try {
      // AI modified: a read receipt only refreshes the lists; the user owns the open dialog.
      await markNotificationAsRead(item.id);
      if (generation !== runtime.generation.value) return;
      await invalidateNotificationQueries();
    } catch {
      if (generation === runtime.generation.value) toast.error(t('notifications.markReadFailed'));
    } finally {
      inFlightReadIds.delete(item.id);
    }
  }
}

async function handleMarkAllRead() {
  if (markingAll.value || unreadCount.value === 0) return;
  markingAll.value = true;
  try {
    await markAllNotificationsAsRead();
    await invalidateNotificationQueries();
    toast.success(t('notifications.markAllReadSuccess'));
  } catch {
    toast.error(t('notifications.markAllReadFailed'));
  } finally {
    markingAll.value = false;
  }
}

function handleViewAll() {
  popoverOpen.value = false;
  void router.push('/notifications');
}

function handleJumpToLink(linkUrl: string) {
  detailOpen.value = false;
  if (linkUrl.startsWith('/')) {
    void router.push(linkUrl);
  }
}
</script>

<template>
  <Popover v-model:open="popoverOpen">
    <PopoverTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        type="button"
        data-shell-trigger="notifications"
        class="relative size-10 rounded-lg text-muted-foreground md:size-9"
        :title="t('notifications.title')"
        :aria-label="
          unreadCount > 0
            ? t('notifications.bellUnreadLabel', { count: unreadCount })
            : t('notifications.bellLabel')
        "
      >
        <Bell aria-hidden="true" />
        <span
          v-if="unreadCount > 0"
          data-testid="notifications-badge"
          class="pointer-events-none absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-destructive-foreground"
        >
          {{ badgeText }}
        </span>
      </Button>
    </PopoverTrigger>

    <PopoverContent
      @close-auto-focus="restorePopoverFocus"
      align="end"
      :side-offset="8"
      class="shell-theme shell-popover w-[360px] max-w-[calc(100vw-1.5rem)] p-0"
    >
      <div class="flex items-center justify-between gap-2 px-4 py-3">
        <div class="flex items-center gap-2">
          <h2 class="text-sm font-semibold text-foreground">{{ t('notifications.title') }}</h2>
          <Badge v-if="unreadCount > 0" variant="secondary" class="h-5 px-1.5 text-[11px]">
            {{ t('notifications.unreadBadge', { count: unreadCount }) }}
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="sm"
          class="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          :disabled="unreadCount === 0 || markingAll"
          @click="handleMarkAllRead"
        >
          <CheckCheck class="size-3.5" aria-hidden="true" />
          <span>{{ t('notifications.markAllRead') }}</span>
        </Button>
      </div>

      <div class="flex items-center gap-1 px-4 pb-2.5">
        <Button
          :variant="activeTab === 'all' ? 'secondary' : 'ghost'"
          size="sm"
          class="h-7 rounded-md px-2.5 text-xs"
          @click="activeTab = 'all'"
        >
          {{ t('notifications.tabs.all') }}
        </Button>
        <Button
          :variant="activeTab === 'unread' ? 'secondary' : 'ghost'"
          size="sm"
          class="h-7 rounded-md px-2.5 text-xs"
          @click="activeTab = 'unread'"
        >
          {{ t('notifications.tabs.unread') }}
        </Button>
      </div>

      <Separator />

      <div class="max-h-[340px] overflow-y-auto [scrollbar-width:thin]">
        <div v-if="listQuery.isPending.value" class="space-y-3 p-4">
          <Skeleton v-for="idx in 3" :key="idx" class="h-14 w-full rounded-lg" />
        </div>

        <div
          v-else-if="listQuery.isError.value"
          role="alert"
          class="flex items-center justify-center gap-2 p-4 text-sm"
        >
          {{ t('form.loadFailed') }}
          <Button
            size="sm"
            variant="outline"
            :disabled="listQuery.isFetching.value"
            @click="listQuery.refetch()"
            >{{ t('common.retry') }}</Button
          >
        </div>
        <div
          v-else-if="!(listQuery.data.value?.records.length ?? 0)"
          class="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center text-muted-foreground"
        >
          <Inbox class="size-8 opacity-40" aria-hidden="true" />
          <p class="text-xs">
            {{
              activeTab === 'unread' ? t('notifications.emptyUnread') : t('notifications.emptyAll')
            }}
          </p>
        </div>

        <ul v-else class="divide-y divide-border/60">
          <li v-for="item in listQuery.data.value?.records ?? []" :key="item.id">
            <Button
              variant="ghost"
              type="button"
              class="flex h-auto w-full flex-col items-start gap-1.5 rounded-none px-4 py-3 text-left font-normal whitespace-normal hover:bg-muted/60"
              @click="handleSelectItem(item)"
            >
              <div class="flex w-full items-center gap-2">
                <span
                  v-if="!item.isRead"
                  class="size-2 shrink-0 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <Badge
                  :variant="getCategoryBadgeVariant(item.category)"
                  :class="['h-5 shrink-0 px-1.5 text-[10px]', getCategoryBadgeClass(item.category)]"
                >
                  {{ getCategoryLabel(item.category) }}
                </Badge>
                <span
                  class="min-w-0 flex-1 truncate text-xs"
                  :class="
                    item.isRead
                      ? 'font-normal text-muted-foreground'
                      : 'font-semibold text-foreground'
                  "
                >
                  {{ item.title }}
                </span>
              </div>
              <p class="line-clamp-2 w-full text-xs text-muted-foreground">
                {{ item.content }}
              </p>
              <div
                class="flex w-full items-center justify-between text-[11px] text-muted-foreground/80"
              >
                <span>{{ item.senderName }}</span>
                <span>{{ formatTime(item.createdAt) }}</span>
              </div>
            </Button>
          </li>
        </ul>
      </div>

      <Separator />

      <div class="p-2">
        <Button
          variant="ghost"
          size="sm"
          class="h-8 w-full justify-center text-xs text-primary hover:text-primary"
          @click="handleViewAll"
        >
          {{ t('notifications.viewAll') }}
        </Button>
      </div>
    </PopoverContent>
  </Popover>

  <Dialog v-model:open="detailOpen">
    <DialogContent
      v-if="activeDetail"
      class="sm:max-w-lg"
      @close-auto-focus.prevent="restoreDetailFocus"
    >
      <DialogHeader>
        <div class="mb-1 flex items-center gap-2">
          <Badge
            :variant="getCategoryBadgeVariant(activeDetail.category)"
            :class="getCategoryBadgeClass(activeDetail.category)"
          >
            {{ getCategoryLabel(activeDetail.category) }}
          </Badge>
          <span class="text-xs text-muted-foreground">
            {{ activeDetail.senderName }} · {{ formatTime(activeDetail.createdAt) }}
          </span>
        </div>
        <DialogTitle>{{ activeDetail.title }}</DialogTitle>
        <DialogDescription class="sr-only">
          {{ t('notifications.detailDescription') }}
        </DialogDescription>
      </DialogHeader>
      <div
        class="max-h-[60dvh] overflow-y-auto break-words whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-foreground"
      >
        {{ activeDetail.content }}
      </div>
      <DialogFooter class="gap-2">
        <Button
          v-if="activeDetail.linkUrl && activeDetail.linkUrl.startsWith('/')"
          variant="outline"
          class="gap-1.5"
          @click="handleJumpToLink(activeDetail.linkUrl)"
        >
          <ExternalLink class="size-3.5" aria-hidden="true" />
          <span>{{ t('notifications.openLink') }}</span>
        </Button>
        <Button @click="detailOpen = false">{{ t('common.close') }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
