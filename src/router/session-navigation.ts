// AI modified: explicit imports expose dependencies to type and boundary checks.
import { watch, type Ref } from 'vue';
import type { Router, NavigationGuard } from 'vue-router';
import type { RoutePermission } from '../auth/permissions';
import type { Session } from '../auth/session';
import { pageRoutes } from './page-meta';

// AI modified: return destinations are known local pages, never arbitrary URLs or auth loops.
export function safeReturnPath(candidate: unknown, router: Pick<Router, 'resolve'>): string {
  if (
    typeof candidate !== 'string' ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    [...candidate].some((character) => character.charCodeAt(0) <= 32)
  )
    return '/';
  try {
    const target = new URL(candidate, 'https://app.invalid');
    if (target.origin !== 'https://app.invalid') return '/';
    const { name } = router.resolve(target.pathname);
    if (!pageRoutes.some((page) => page.name === name)) return '/';
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return '/';
  }
}
export function installSessionNavigation(
  router: Router,
  session: Session,
  workspaceLocked?: Readonly<Ref<boolean>>,
) {
  // AI modified: reject history moves before redirects, and recheck if the screen locked during a lazy navigation.
  const guardWorkspace: NavigationGuard = (to, from) => {
    if (
      !workspaceLocked?.value ||
      session.status.value !== 'authenticated' ||
      !from.matched.length ||
      from.meta.layout === 'standalone'
    )
      return;
    if (to.name === 'change-password' && session.account.value?.mustChangePassword) return;
    if (
      to.name === 'forbidden' &&
      !session.can(from.meta.permission as RoutePermission | undefined)
    )
      return;
    return false;
  };
  router.beforeEach(guardWorkspace);
  router.beforeResolve(guardWorkspace);
  let pendingNavigations = 0;
  router.beforeEach(async (to, from) => {
    pendingNavigations++;
    try {
      // AI modified: ordinary navigation and background checks still verify with the server.
      const isEntryRedirect =
        (from.name === 'login' || from.name === 'change-password') &&
        (to.fullPath === safeReturnPath(from.query.redirect, router) ||
          (to.name === 'change-password' && session.account.value?.mustChangePassword));
      if (!(isEntryRedirect && session.consumeEntrySession()))
        await session.restore(session.status.value === 'authenticated');
      if (to.name === 'session-status') return true;
      const target = safeReturnPath(
        to.name === 'login' || to.name === 'change-password' ? to.query.redirect : to.fullPath,
        router,
      );
      if (
        ['recovery-error', 'logout-pending', 'signing-out', 'changed'].includes(
          session.status.value,
        )
      )
        return { name: 'session-status', query: { redirect: target }, replace: true };
      if (session.status.value === 'authenticated') {
        if (session.account.value?.mustChangePassword) {
          return to.name === 'change-password'
            ? true
            : { name: 'change-password', query: { redirect: target }, replace: true };
        }
        if (to.name === 'login' || to.name === 'change-password') return target;
        const requiredPermission = to.meta.permission as RoutePermission | undefined;
        if (requiredPermission && !session.can(requiredPermission)) {
          return { name: 'forbidden', replace: true };
        }
        return true;
      }
      return to.meta.public ? true : { name: 'login', query: { redirect: target }, replace: true };
    } finally {
      pendingNavigations--;
    }
  });
  // Account invalidation also hides and leaves an already-open page, not only future navigations.
  watch(
    // AI modified: a role downgrade or forced password change can keep the same authenticated session.
    [
      session.status,
      () => session.can(router.currentRoute.value.meta.permission as RoutePermission | undefined),
      () => Boolean(session.account.value?.mustChangePassword),
    ],
    ([status, canVisit, mustChangePassword]) => {
      // An in-flight guard owns its destination; a background check owns the currently displayed URL.
      if (pendingNavigations) return;
      const route = router.currentRoute.value;
      if (!route.matched.length || route.name === 'session-status') return;
      const target =
        status === 'signing-out'
          ? '/'
          : safeReturnPath(
              route.name === 'login' || route.name === 'change-password'
                ? route.query.redirect
                : route.fullPath,
              router,
            );
      if (['recovery-error', 'logout-pending', 'signing-out', 'changed'].includes(status))
        void router.replace({ name: 'session-status', query: { redirect: target } });
      else if (status === 'authenticated' && mustChangePassword) {
        if (route.name !== 'change-password')
          void router.replace({ name: 'change-password', query: { redirect: target } });
      } else if (status === 'authenticated' && !canVisit)
        void router.replace({ name: 'forbidden' });
      else if (status === 'anonymous' && !route.meta.public)
        void router.replace({ name: 'login', query: { redirect: target } });
    },
    { flush: 'sync' },
  );
}
