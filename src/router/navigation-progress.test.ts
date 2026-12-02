import { expect, test, vi } from 'vite-plus/test';
import { createMemoryHistory, createRouter } from 'vue-router';
import { trackRouteProgress } from './navigation-progress';

test('skips fast routes and tracks delayed guards through cancellation, failure and completion', async () => {
  vi.useFakeTimers();
  try {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:page?', component: {} }],
    });
    const progress = trackRouteProgress(router);
    await router.push('/');
    expect(progress.value).toBe('idle');
    let releaseGuard!: () => void;
    const waiting = new Promise<void>((resolve) => {
      releaseGuard = resolve;
    });
    let guardStarted!: () => void;
    const entered = new Promise<void>((resolve) => {
      guardStarted = resolve;
    });
    router.beforeEach(async (to) => {
      if (to.path === '/slow') {
        guardStarted();
        await waiting;
      }
    });
    const navigation = router.push('/slow');
    await entered;
    vi.advanceTimersByTime(149);
    expect(progress.value).toBe('idle');
    vi.advanceTimersByTime(1);
    expect(progress.value).toBe('loading');
    await router.push('/other');
    releaseGuard();
    await navigation;
    expect(progress.value).toBe('complete');
    vi.advanceTimersByTime(120);
    expect(progress.value).toBe('idle');
    const failure = Error('route failed');
    router.beforeResolve(() => {
      vi.advanceTimersByTime(150);
      throw failure;
    });
    await expect(router.push('/failed')).rejects.toBe(failure);
    expect(progress.value).toBe('complete');
    vi.advanceTimersByTime(120);
    expect(progress.value).toBe('idle');
  } finally {
    vi.useRealTimers();
  }
});

test.each([
  ['/forbidden', '/system/users'],
  ['/', '/login'],
])('settles a guard redirect back to %s', async (current, redirected) => {
  vi.useFakeTimers();
  try {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: {} }],
    });
    const progress = trackRouteProgress(router);
    await router.push(current);
    router.beforeEach((to) => {
      if (to.path === redirected) return '/intermediate';
      if (to.path === '/intermediate') return current;
    });
    await router.push(redirected);
    vi.advanceTimersByTime(300);
    expect(router.currentRoute.value.path).toBe(current);
    expect(progress.value).toBe('idle');
  } finally {
    vi.useRealTimers();
  }
});
