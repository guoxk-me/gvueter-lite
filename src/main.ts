// AI modified: explicit imports expose dependencies to type and boundary checks.
import { reportClientError } from './composables/use-error-reporter';
import { type App as VueApp, computed, createApp, shallowRef } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { createQueryRuntime, queryRuntimeKey } from './query/runtime';
import {
  type Session,
  createSession,
  sessionKey,
  sessionEventKey,
  unavailableSessionGateway,
} from './auth/session';
import { configureApiAuthBridge } from './api/client';
import { createRealSessionGateway } from './api/auth';
import { routeProgressKey, trackRouteProgress } from './router/navigation-progress';
import { useScreenLock, screenLockKey } from './layouts/use-screen-lock';
import { installSessionNavigation } from './router/session-navigation';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from './composables/use-display-preferences';
import { i18n, t } from './locales';
import './styles/main.css';
import 'vue-sonner/style.css';
import { resolveModelContext } from './composables/webmcp/adapter';
import { webMcpRuntimeKey } from './composables/webmcp/use-webmcp-tool';
import type { WebMcpRuntime } from './composables/webmcp/runtime';
import { createAppRouter } from './router';

// AI modified: initialize display preferences early so locale and color mode apply before mount.
const preferences = createDisplayPreferences();

// AI modified: only development and the explicitly selected static demo load the mock gateway.
async function start() {
  await preferences.waitForLocale();
  const apiMode = import.meta.env.VITE_API_MODE;
  let gateway = unavailableSessionGateway;
  if (import.meta.env.MODE === 'mock-demo' || (import.meta.env.DEV && apiMode !== 'real')) {
    const { startMocks } = await import('./mocks/browser');
    gateway = await startMocks();
  } else if (apiMode === 'real') {
    gateway = createRealSessionGateway();
  }
  let operationStorage: Storage | undefined;
  try {
    operationStorage = sessionStorage;
  } catch {
    /* The runtime reports unavailable persistence. */
  }
  // AI modified: verified identity drives Query cleanup; Mock is selected only by the development entry.
  const crossTabStorage = {
    getItem: (key: string) => localStorage.getItem(key),
    setItem: (key: string, content: string) => localStorage.setItem(key, content),
    removeItem: (key: string) => localStorage.removeItem(key),
  };
  const session = createSession(gateway, crossTabStorage);
  configureApiAuthBridge({
    getAuthContext: () => session.account.value?.authContext ?? null,
    onAuthContextMismatch: () => session.changedElsewhere(),
    onAccessDenied: () => {
      if (session.status.value === 'authenticated') {
        void session.restore(true);
      }
    },
  });
  const runtime = createQueryRuntime({
    identity: session.identity,
    hasLeftSession: computed(() =>
      ['anonymous', 'signing-out', 'logout-pending', 'changed'].includes(session.status.value),
    ),
    storage: operationStorage,
    notify: (message, tone = 'error') => toast[tone](message),
  });
  const { default: App } = await import('./App.vue');
  // AI modified: resolve direct URLs before mounting so navigation never flashes the wrong page.
  const router = createAppRouter();
  const progress = trackRouteProgress(router);
  const screenLock = useScreenLock(
    computed(() => session.account.value?.authContext),
    session.status,
  );
  installSessionNavigation(router, session, screenLock.locked);
  const webMcp = shallowRef<WebMcpRuntime | null>(null);
  const app = createApp(App, { hasPublicSettings: gateway !== unavailableSessionGateway })
    .provide(
      webMcpRuntimeKey,
      computed(() => (screenLock.locked.value ? null : webMcp.value)),
    )
    .provide(displayPreferencesKeySymbol, preferences)
    .provide(routeProgressKey, progress)
    .provide(screenLockKey, screenLock)
    .provide(sessionKey, session)
    .provide(queryRuntimeKey, runtime)
    .use(i18n)
    .use(VueQueryPlugin, { queryClient: runtime.client })
    .use(router);
  installGlobalErrorHandlers(app, router);
  app.mount('#app');
  installSessionListeners(session);
  // AI modified: load tool schemas only when a browser host is available.
  const host = import.meta.env.VITE_WEBMCP_ENABLED !== 'false' && resolveModelContext();
  if (host) {
    let isUnmounted = false;
    let stopTools: (() => void) | undefined;
    app.onUnmount(() => {
      isUnmounted = true;
      stopTools?.();
      webMcp.value?.dispose();
      webMcp.value = null;
    });
    void Promise.all([import('./features/webmcp'), router.isReady()])
      .then(([{ createWebMcpRuntime, installWebMcp }]) => {
        if (isUnmounted) return;
        const tools = createWebMcpRuntime(host);
        stopTools = installWebMcp({
          webMcp: tools,
          session,
          router,
          queryRuntime: runtime,
          preferences,
          locked: screenLock.locked,
        });
        webMcp.value = tools;
      })
      .catch((error: unknown) => reportClientError(error, 'webmcp.install'));
  }
}

function installGlobalErrorHandlers(app: VueApp, router: ReturnType<typeof createAppRouter>) {
  app.config.errorHandler = (error, component, source) => {
    reportClientError(error, source, component?.$options.name);
  };
  router.onError((error, to) => {
    reportClientError(error, 'router');
    // AI modified: a failed destination can be retried without guessing its dynamic parameters.
    if (
      to.name !== 'server-error' &&
      error instanceof Error &&
      'status' in error &&
      Number(error.status) >= 500
    ) {
      void router
        .replace({ name: 'server-error', query: { retry: to.fullPath } })
        .catch(() => undefined);
    }
    toast.error(t('clientError.navigation'), {
      action: { label: t('clientError.reload'), onClick: () => location.reload() },
    });
  });
  window.addEventListener('error', (event) =>
    reportClientError(event.error ?? event.message, 'window'),
  );
  window.addEventListener('unhandledrejection', (event) =>
    reportClientError(event.reason, 'promise'),
  );
}

function installSessionListeners(session: Session) {
  window.addEventListener('storage', (event) => {
    if (event.key === sessionEventKey) session.changedElsewhere();
  });
  const verifySession = () => {
    if (document.visibilityState === 'visible' && session.status.value === 'authenticated')
      void session.restore(true);
  };
  window.addEventListener('focus', verifySession);
  document.addEventListener('visibilitychange', verifySession);
}
void start().catch((error) => {
  const root = document.getElementById('app');
  if (root) {
    root.setAttribute('role', 'alert');
    root.textContent = i18n.global.te('http.bootstrapFailed')
      ? t('http.bootstrapFailed', {
          message: error instanceof Error ? error.message : t('common.unknownError'),
        })
      : '页面加载失败，请刷新重试。 / Unable to load the page. Please refresh.';
  }
});
