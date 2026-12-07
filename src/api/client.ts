import { isAxiosError } from 'axios';
import { createHttpClient } from '../http';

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
  (error: unknown) => {
    if (!isAxiosError<{ code?: string }>(error)) return Promise.reject(error);
    const sentContext = error.config?.headers.get('X-Auth-Context');
    // AI modified: stale responses cannot invalidate a newer login or its permissions.
    if (!sentContext || sentContext !== activeBridge?.getAuthContext())
      return Promise.reject(error);
    const status = error.response?.status;
    const code = error.response?.data?.code;
    if (status === 409 && (code === 'AUTH_CONTEXT_MISMATCH' || code === 'AUTH_CONTEXT_CHANGED')) {
      activeBridge?.onAuthContextMismatch?.();
    } else if (status === 401 && code === 'UNAUTHORIZED') {
      (activeBridge?.onUnauthorized ?? activeBridge?.onAccessDenied)?.();
    } else if (status === 403 && code === 'FORBIDDEN') {
      activeBridge?.onAccessDenied?.();
    }
    return Promise.reject(error);
  },
);

export function configureApiAuthBridge(bridge: ApiAuthBridge | null): void {
  activeBridge = bridge;
}
