import { afterEach, expect, test, vi } from 'vite-plus/test';
import { effectScope, shallowRef } from 'vue';
import { createQueryRuntime, type QueryIdentity } from '@/query/runtime';
import { useNotificationStream } from './use-notification-stream';

class NotificationConnection extends EventTarget {
  static connections: NotificationConnection[] = [];
  onerror?: () => void;
  close = vi.fn();
  readonly url: string;
  constructor(url: string) {
    super();
    this.url = url;
    NotificationConnection.connections.push(this);
  }
  publish(unreadCount: number, title?: string) {
    this.dispatchEvent(
      new MessageEvent('unread_updated', {
        data: JSON.stringify({
          type: 'unread_updated',
          unreadCount,
          ...(title && { latest: { id: 'post-1', title, category: 'announcement' } }),
        }),
      }),
    );
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  NotificationConnection.connections = [];
});

test('reconnects with polling fallback, isolates accounts and releases timers on disposal', () => {
  vi.useFakeTimers();
  vi.stubGlobal('EventSource', NotificationConnection);
  const identity = shallowRef<QueryIdentity | null>({ accountId: 'one', context: 'context-1' });
  const notify = vi.fn();
  const runtime = createQueryRuntime({ identity, notify, storage: sessionStorage });
  const scope = effectScope();
  const connected = scope.run(() => useNotificationStream(runtime, true))!;
  const first = NotificationConnection.connections[0]!;
  expect(first.url).toBe('/api/notifications/stream?authContext=context-1');
  expect(connected.value).toBe(false);
  first.publish(4, 'New post');
  first.publish(4, 'New post');
  expect(notify).toHaveBeenCalledExactlyOnceWith('New post', 'info');
  expect(connected.value).toBe(true);
  expect(runtime.client.getQueryData(['context-1', 'notifications', 'unread-count'])).toBe(4);
  first.onerror!();
  expect(first.close).toHaveBeenCalledOnce();
  expect(connected.value).toBe(false);
  vi.advanceTimersByTime(2999);
  expect(NotificationConnection.connections).toHaveLength(1);
  vi.advanceTimersByTime(1);
  const second = NotificationConnection.connections[1]!;
  second.onerror!();
  vi.advanceTimersByTime(5999);
  expect(NotificationConnection.connections).toHaveLength(2);
  vi.advanceTimersByTime(1);
  const third = NotificationConnection.connections[2]!;
  identity.value = { accountId: 'two', context: 'context-2' };
  expect(third.close).toHaveBeenCalledOnce();
  third.publish(9, 'Old account');
  expect(notify).toHaveBeenCalledTimes(1);
  expect(
    runtime.client.getQueryData(['context-1', 'notifications', 'unread-count']),
  ).toBeUndefined();
  const current = NotificationConnection.connections[3]!;
  current.publish(1);
  expect(runtime.client.getQueryData(['context-2', 'notifications', 'unread-count'])).toBe(1);
  current.onerror!();
  scope.stop();
  vi.advanceTimersByTime(30_000);
  expect(NotificationConnection.connections).toHaveLength(4);
  runtime.dispose();
});

test('keeps polling available when the browser denies EventSource', () => {
  vi.stubGlobal(
    'EventSource',
    class {
      constructor() {
        throw new DOMException('Blocked', 'SecurityError');
      }
    },
  );
  const runtime = createQueryRuntime({
    identity: shallowRef({ accountId: 'one', context: 'context-1' }),
    notify: vi.fn(),
    storage: sessionStorage,
  });
  const scope = effectScope();
  expect(scope.run(() => useNotificationStream(runtime, true))?.value).toBe(false);
  scope.stop();
  runtime.dispose();
});
