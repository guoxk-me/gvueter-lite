// AI modified: the browser owns interception for the page lifetime, including unrelated Vite hot updates.
import { setupWorker } from 'msw/browser';
import { createMockSessionGateway } from './auth/client';
import { authHandlers } from './auth/handlers';
import { handlers } from './contacts/handlers';
import { identityHandlers, restoreDemoDirectory } from './identity/handlers';

export async function startMocks() {
  await restoreDemoDirectory();
  const worker = setupWorker(...authHandlers, ...identityHandlers, ...handlers);
  async function start() {
    await worker.start({
      serviceWorker: { url: import.meta.env.BASE_URL + 'mockServiceWorker.js' },
      onUnhandledFrame: 'bypass',
    });
  }
  await start();

  // Concurrent session requests after browser suspension share one reactivation.
  let recovery: Promise<void> | undefined;
  return createMockSessionGateway(() => {
    recovery ??= Promise.resolve(worker.stop())
      .then(start)
      .finally(() => {
        recovery = undefined;
      });
    return recovery;
  });
}
