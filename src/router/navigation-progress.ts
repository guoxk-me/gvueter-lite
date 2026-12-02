import { readonly, shallowRef, type InjectionKey, type Ref } from 'vue';
import type { RouteLocationNormalized, Router } from 'vue-router';

type RouteProgress = 'idle' | 'loading' | 'complete';
export const routeProgressKey: InjectionKey<Readonly<Ref<RouteProgress>>> =
  Symbol('route-progress');

export function trackRouteProgress(router: Router) {
  const progress = shallowRef<RouteProgress>('idle');
  let pending: RouteLocationNormalized | RouteLocationNormalized['redirectedFrom'];
  let timer: ReturnType<typeof setTimeout>;
  router.beforeEach((to) => {
    clearTimeout(timer);
    pending = to.redirectedFrom ?? to;
    if (progress.value === 'idle') {
      timer = setTimeout(() => {
        progress.value = 'loading';
      }, 150);
    } else progress.value = 'loading';
  });
  function finish(to: RouteLocationNormalized) {
    // AI modified: a canceled older navigation cannot finish the progress indicator of its replacement.
    // A guard redirect back to the current route skips beforeEach for the duplicated destination.
    if (pending !== (to.redirectedFrom ?? to)) return;
    pending = undefined;
    clearTimeout(timer);
    if (progress.value !== 'loading') return;
    progress.value = 'complete';
    timer = setTimeout(() => {
      progress.value = 'idle';
    }, 120);
  }
  router.afterEach(finish);
  router.onError((_error, to) => finish(to));
  return readonly(progress);
}
