// AI modified: explicit imports expose dependencies to type and boundary checks.
import { reportClientError } from './composables/use-error-reporter';
import { computed, createApp } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { createQueryRuntime, queryRuntimeKey } from './query/runtime';
import {
  createSession,
  sessionKey,
  sessionEventKey,
  unavailableSessionGateway,
} from './auth/session';
import { configureApiAuthBridge, createRealSessionGateway } from './api/auth';
import { installSessionNavigation } from './router/session-navigation';
import {
  createDisplayPreferences,
  displayPreferencesKeySymbol,
} from './composables/use-display-preferences';
import { i18n, t } from './locales';
import './styles/main.css';
import 'vue-sonner/style.css';
import { getPublicSettings } from './api/settings';
import { applySiteBrand } from './config/brand';
import { createAppRouter } from './router';

// AI modified: initialize display preferences early so locale and color mode apply before mount.
const preferences = createDisplayPreferences();

// AI modified: only development and the explicitly selected static demo load the mock gateway.
async function start() {
  const apiMode = import.meta.env.VITE_API_MODE;
  let gateway = unavailableSessionGateway;
  if (import.meta.env.MODE === 'mock-demo' || (import.meta.env.DEV && apiMode !== 'real')) {
    const { startMocks } = await import('./mocks/browser');
    gateway = await startMocks();
  } else if (apiMode === 'real') {
    gateway = createRealSessionGateway();
  }
  // AI modified: branding is optional, including during an outage of the public endpoint.
  if (gateway !== unavailableSessionGateway)
    void getPublicSettings()
      .then(applySiteBrand)
      .catch(() => {});
  let storage: Storage | undefined;
  try {
    storage = sessionStorage;
  } catch {
    /* The runtime reports unavailable persistence. */
  }
  // AI modified: verified identity drives Query cleanup; Mock is selected only by the development entry.
  const sessionStorageArea = {
    getItem: (key: string) => localStorage.getItem(key),
    setItem: (key: string, content: string) => localStorage.setItem(key, content),
    removeItem: (key: string) => localStorage.removeItem(key),
  };
  const session = createSession(gateway, sessionStorageArea);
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
    storage,
    notify: (message, tone = 'error') => toast[tone](message),
  });
  const { default: App } = await import('./App.vue');
  // AI modified: resolve direct URLs before mounting so navigation never flashes the wrong page.
  const router = createAppRouter();
  installSessionNavigation(router, session);
  const app = createApp(App)
    .provide(displayPreferencesKeySymbol, preferences)
    .provide(sessionKey, session)
    .provide(queryRuntimeKey, runtime)
    .use(i18n)
    .use(VueQueryPlugin, { queryClient: runtime.client })
    .use(router);
  // Mount the restoration gate immediately; the guard still waits before mounting protected pages.
  app.config.errorHandler = (error, component, source) => {
    reportClientError(error, source, component?.$options.name);
  };
  router.onError((error) => {
    reportClientError(error, 'router');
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
  app.mount('#app');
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
    root.textContent = t('http.bootstrapFailed', {
      message: error instanceof Error ? error.message : t('common.unknownError'),
    });
  }
});
