import { afterEach, expect, test, vi } from 'vite-plus/test';
import { effectScope, shallowRef } from 'vue';
import { sha256 } from 'js-sha256';
import { useScreenLock } from './use-screen-lock';
import type { SessionStatus } from '@/auth/session';

afterEach(() => sessionStorage.clear());

test('the same tab retains its lock after reload and recovery but a new context cannot reuse it', () => {
  const context = shallowRef<string | undefined>('session-a');
  const status = shallowRef<SessionStatus>('authenticated');
  const scope = effectScope();
  try {
    const first = scope.run(() => useScreenLock(context, status))!;
    expect(first.lock()).toBe(true);
    expect(sessionStorage.getItem('gvueter.screen-lock.v1:' + sha256('session-a'))).toBe('1');
    const restored = scope.run(() => useScreenLock(context, status))!;
    expect(restored.locked.value).toBe(true);
    status.value = 'recovery-error';
    context.value = undefined;
    context.value = 'session-a';
    status.value = 'authenticated';
    expect(restored.locked.value).toBe(true);
    restored.unlock('session-b');
    expect(restored.locked.value).toBe(true);
    context.value = 'session-b';
    expect(restored.locked.value).toBe(false);
    expect(sessionStorage.length).toBe(0);
    restored.lock();
    status.value = 'signing-out';
    expect(sessionStorage.length).toBe(1);
    status.value = 'logout-pending';
    status.value = 'anonymous';
    expect(restored.locked.value).toBe(false);
    expect(sessionStorage.length).toBe(1);
    status.value = 'authenticated';
    expect(restored.locked.value).toBe(true);
    status.value = 'signing-out';
    status.value = 'anonymous';
    expect(sessionStorage.length).toBe(0);
  } finally {
    scope.stop();
  }
});

test('unavailable session storage requires verification on reload and permits the verified tab to resume', () => {
  const context = shallowRef('session-a');
  const status = shallowRef<SessionStatus>('authenticated');
  const scope = effectScope();
  const denied = () => {
    throw new DOMException('Storage is disabled', 'SecurityError');
  };
  const storage = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(denied);
  try {
    const first = scope.run(() => useScreenLock(context, status))!;
    expect(first.locked.value).toBe(true);
    first.unlock('other');
    expect(first.locked.value).toBe(true);
    first.unlock('session-a');
    expect(first.locked.value).toBe(false);
    status.value = 'recovery-error';
    status.value = 'authenticated';
    expect(first.locked.value).toBe(false);
    const restored = scope.run(() => useScreenLock(context, status))!;
    expect(restored.locked.value).toBe(true);
  } finally {
    storage.mockRestore();
    scope.stop();
  }
});
