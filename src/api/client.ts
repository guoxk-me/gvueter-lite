import { isAxiosError } from 'axios';
import { createHttpClient, readErrorBody } from '../http';

// AI modified: every API domain shares the same active session context.
export const apiClient = createHttpClient({
  baseURL: '/api',
  withCredentials: true,
});

export interface ApiAuthBridge {
  getAuthContext: () => string | null;
  onAuthContextMismatch?: () => void;
  onUnauthorized?: () => void;
  onAccessDenied?: () => void;
}

let activeBridge: ApiAuthBridge | null = null;

apiClient.interceptors.request.use((config) => {
  const authContext = activeBridge?.getAuthContext();
  if (authContext && !config.headers.has('X-Auth-Context')) {
    config.headers.set('X-Auth-Context', authContext);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!isAxiosError<unknown>(error)) return Promise.reject(error);
    const sentContext = error.config?.headers.get('X-Auth-Context');
    // AI modified: stale responses cannot invalidate a newer login or its permissions.
    if (!sentContext || sentContext !== activeBridge?.getAuthContext())
      return Promise.reject(error);
    const status = error.response?.status;
    if (status === 401 || status === 403 || status === 409) {
      let body: unknown = error.response?.data;
      try {
        body = await readErrorBody(body, error.response?.headers['content-type']);
      } catch {
        /* Preserve rejection even when a binary error body cannot be decoded. */
      }
      // Re-verify active context after async Blob decoding before notifying the session bridge.
      if (sentContext !== activeBridge?.getAuthContext()) return Promise.reject(error);
      const code =
        typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
          ? body.code
          : undefined;
      handleSessionFailure(status, code);
    }
    return Promise.reject(error);
  },
);

function handleSessionFailure(status: number, code?: string) {
  if (status === 409 && (code === 'AUTH_CONTEXT_MISMATCH' || code === 'AUTH_CONTEXT_CHANGED')) {
    activeBridge?.onAuthContextMismatch?.();
  } else if (status === 401 && code !== 'INVALID_CREDENTIALS') {
    (activeBridge?.onUnauthorized ?? activeBridge?.onAccessDenied)?.();
  } else if (status === 403 && code === 'FORBIDDEN') {
    activeBridge?.onAccessDenied?.();
  }
}

export function configureApiAuthBridge(bridge: ApiAuthBridge | null): void {
  activeBridge = bridge;
}

// AI modified: use fetch for streaming but retain the session bridge and stale-response rules.
export async function streamPost(
  path: string,
  body: unknown,
  signal: AbortSignal,
  receive: (event: string, payload: unknown) => void,
) {
  const context = activeBridge?.getAuthContext();
  if (!context) throw new Error('UNAUTHORIZED');
  const response = await fetch('/api' + path, {
    method: 'POST',
    credentials: 'include',
    signal,
    headers: {
      'X-Auth-Context': context,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => null);
    const code =
      problem &&
      typeof problem === 'object' &&
      'code' in problem &&
      typeof problem.code === 'string'
        ? problem.code
        : undefined;
    if (context === activeBridge?.getAuthContext()) handleSessionFailure(response.status, code);
    throw new Error(code ?? 'HTTP_ERROR');
  }
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream'))
    throw new Error('INVALID_STREAM');
  await readEventStream(response.body, (event, payload) => {
    signal.throwIfAborted();
    if (context !== activeBridge?.getAuthContext()) throw new Error('AUTH_CONTEXT_CHANGED');
    receive(event, payload);
  });
}

export async function readEventStream(
  body: ReadableStream<Uint8Array>,
  receive: (event: string, payload: unknown) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      pending += decoder.decode(chunk.value, { stream: true });
      const frames = pending.split(/\r?\n\r?\n/);
      pending = frames.pop() ?? '';
      for (const frame of frames) {
        const lines = frame.split(/\r?\n/);
        const event = lines
          .find((line) => line.startsWith('event:'))
          ?.slice(6)
          .trim();
        const json = lines
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (event && json) receive(event, JSON.parse(json) as unknown);
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
