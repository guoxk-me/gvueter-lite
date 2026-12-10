import { ApiError, createHttpClient } from '../../http';
import { revokeResultSchema } from '../../api/shared/results';
import { sessionSchema, type SessionGateway } from '../../api/auth/contracts';

// AI modified: all provisional auth URLs belong to the development adapter, not a real API contract.
export function createMockSessionGateway(restartMocks: () => Promise<void>): SessionGateway {
  const client = createHttpClient({ baseURL: '/_mock/auth', timeout: 5000 });
  // AI modified: replay once only when the dev server confirms the worker never handled this request.
  // Network errors and ambiguous write outcomes must retain the normal failure path.
  async function requestWithMockRecovery<T>(
    request: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        error.status !== 503 ||
        error.code !== 'MOCK_WORKER_UNAVAILABLE'
      )
        throw error;
      signal?.throwIfAborted();
      await restartMocks();
      signal?.throwIfAborted();
      return request();
    }
  }
  return {
    async restore(signal) {
      try {
        return await requestWithMockRecovery(
          () => client.get('/session', { schema: sessionSchema.nullable(), signal }),
          signal,
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    login: (credentials, signal) =>
      requestWithMockRecovery(
        () => client.post('/login', credentials, { schema: sessionSchema, signal }),
        signal,
      ),
    async logout(authContext, signal) {
      await requestWithMockRecovery(
        () =>
          client.post(
            '/logout',
            {},
            {
              schema: revokeResultSchema,
              headers: { 'X-Auth-Context': authContext },
              signal,
            },
          ),
        signal,
      );
    },
    changePassword: (authContext, input, signal) =>
      requestWithMockRecovery(
        () =>
          client.post('/change-password', input, {
            schema: sessionSchema,
            headers: { 'X-Auth-Context': authContext },
            signal,
          }),
        signal,
      ),
    updateProfile: (authContext, input, signal) =>
      requestWithMockRecovery(
        () =>
          client.patch('/profile', input, {
            schema: sessionSchema,
            headers: { 'X-Auth-Context': authContext },
            signal,
          }),
        signal,
      ),
  };
}
