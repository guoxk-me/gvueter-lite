import { readonly, shallowRef, watch } from 'vue';
import { notificationQueryKeys, unreadUpdateSchema } from '@/api/notifications';
import type { QueryRuntime } from '@/query/runtime';

const retryDelays = [3000, 6000, 15000, 30000] as const;

export function useNotificationStream(runtime: QueryRuntime, enabled: boolean) {
  const isConnected = shallowRef(false);
  watch(
    runtime.generation,
    (_generation, _previous, onCleanup) => {
      const context = runtime.identity.value?.context;
      if (!enabled || !context || typeof EventSource === 'undefined') return;
      const streamUrl =
        '/api/notifications/stream?' + new URLSearchParams({ authContext: context });
      let stream: EventSource | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let attempt = 0;
      let lastAnnouncement: string | undefined;
      function connect() {
        let connection: EventSource;
        try {
          connection = new EventSource(streamUrl);
        } catch {
          // AI modified: restrictive browser contexts can reject construction; the bell continues polling.
          return;
        }
        stream = connection;
        connection.addEventListener('unread_updated', (event: MessageEvent<string>) => {
          // AI modified: even a queued frame from an old connection must not repopulate a cleared account cache.
          if (stream !== connection || runtime.identity.value?.context !== context) return;
          let payload: unknown;
          try {
            payload = JSON.parse(event.data);
          } catch {
            return;
          }
          const update = unreadUpdateSchema.safeParse(payload);
          if (!update.success) return;
          const unreadKey = [context, ...notificationQueryKeys.unreadCount];
          void runtime.client.cancelQueries({ queryKey: unreadKey, exact: true });
          runtime.client.setQueryData(unreadKey, update.data.unreadCount);
          isConnected.value = true;
          attempt = 0;
          void runtime.client.invalidateQueries({
            queryKey: [context, ...notificationQueryKeys.list],
          });
          void runtime.client.invalidateQueries({
            queryKey: [context, ...notificationQueryKeys.popovers],
          });
          const latest = update.data.latest;
          if (latest && latest.id !== lastAnnouncement) {
            lastAnnouncement = latest.id;
            runtime.notify(latest.title, 'info');
          }
        });
        connection.onerror = () => {
          if (stream !== connection) return;
          connection.close();
          stream = undefined;
          isConnected.value = false;
          timer = setTimeout(connect, retryDelays[attempt]);
          attempt = Math.min(attempt + 1, retryDelays.length - 1);
        };
      }
      connect();
      onCleanup(() => {
        clearTimeout(timer);
        stream?.close();
        stream = undefined;
        isConnected.value = false;
      });
    },
    { immediate: true, flush: 'sync' },
  );
  return readonly(isConnected);
}
