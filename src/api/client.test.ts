import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vite-plus/test';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw/http';
import { apiClient, configureApiAuthBridge } from './client';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  configureApiAuthBridge(null);
});
afterAll(() => server.close());

test('auth bridge decodes JSON error codes from Blob download and text empty responses', async () => {
  const onAuthContextMismatch = vi.fn();
  const onUnauthorized = vi.fn();
  const onAccessDenied = vi.fn();
  let currentContext: string | null = 'ctx-1';

  configureApiAuthBridge({
    getAuthContext: () => currentContext,
    onAuthContextMismatch,
    onUnauthorized,
    onAccessDenied,
  });

  server.use(
    http.get('*/api/files/1/content', () =>
      HttpResponse.json({ code: 'AUTH_CONTEXT_MISMATCH', message: 'changed' }, { status: 409 }),
    ),
    http.get('*/api/audit-logs/export', () =>
      HttpResponse.json({ code: 'UNAUTHORIZED', message: 'expired' }, { status: 401 }),
    ),
    http.delete('*/api/files/1', () =>
      HttpResponse.json({ code: 'FORBIDDEN', message: 'denied' }, { status: 403 }),
    ),
    http.get('*/api/files/2/content', () => {
      currentContext = 'ctx-2';
      return HttpResponse.json(
        { code: 'AUTH_CONTEXT_MISMATCH', message: 'stale' },
        { status: 409 },
      );
    }),
  );

  await expect(apiClient.download('/files/1/content')).rejects.toThrow();
  expect(onAuthContextMismatch).toHaveBeenCalledTimes(1);

  await expect(apiClient.download('/audit-logs/export')).rejects.toThrow();
  expect(onUnauthorized).toHaveBeenCalledTimes(1);

  await expect(apiClient.requestEmpty({ method: 'DELETE', url: '/files/1' })).rejects.toThrow();
  expect(onAccessDenied).toHaveBeenCalledTimes(1);

  // Stale context after switching account must not trigger callbacks.
  await expect(apiClient.download('/files/2/content')).rejects.toThrow();
  expect(onAuthContextMismatch).toHaveBeenCalledTimes(1);
});
