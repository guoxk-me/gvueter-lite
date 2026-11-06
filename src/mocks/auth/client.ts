import { ApiError, createHttpClient } from '../../http';
import { sessionSchema, type SessionGateway } from '../../api/auth/contracts';

// AI modified: all provisional auth URLs belong to the development adapter, not a real API contract.
export function createMockSessionGateway(): SessionGateway {
  const client = createHttpClient({ baseURL: '/_mock/auth', timeout: 5000 });
  return {
    async restore(signal) {
      try {
        return await client.get('/session', { schema: sessionSchema, signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    login: (credentials, signal) =>
      client.post('/login', credentials, { schema: sessionSchema, signal }),
    logout: (authContext, signal) =>
      client.requestEmpty({
        url: '/logout',
        method: 'POST',
        headers: { 'X-Auth-Context': authContext },
        signal,
      }),
  };
}
