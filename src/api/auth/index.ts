import { revokeResultSchema } from '../shared/results';
import { apiClient } from '../client';
import { ApiError } from '../../http';
import {
  recoveredAccountSchema,
  sessionSchema,
  type SessionGateway,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from './contracts';
export * from './contracts';
const nullableSessionSchema = sessionSchema.nullable();
export function createRealSessionGateway(): SessionGateway {
  return {
    async restore(signal) {
      try {
        return await apiClient.get('/auth/session', {
          schema: nullableSessionSchema,
          signal,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    login: (credentials, signal) =>
      apiClient.post('/auth/login', credentials, { schema: sessionSchema, signal }),
    async logout(authContext, signal) {
      await apiClient.post(
        '/auth/logout',
        {},
        {
          schema: revokeResultSchema,
          headers: { 'X-Auth-Context': authContext },
          signal,
        },
      );
    },
    changePassword: (authContext: string, input: ChangePasswordInput, signal?: AbortSignal) =>
      apiClient.post('/auth/change-password', input, {
        schema: sessionSchema,
        headers: { 'X-Auth-Context': authContext },
        signal,
      }),
    updateProfile: (authContext: string, input: UpdateProfileInput, signal?: AbortSignal) =>
      apiClient.patch('/auth/profile', input, {
        schema: sessionSchema,
        headers: { 'X-Auth-Context': authContext },
        signal,
      }),
  };
}

export function recoverAccount(username: string, recoveryCode: string, newPassword: string) {
  return apiClient.post(
    '/auth/recover',
    { username, recoveryCode, newPassword },
    { schema: recoveredAccountSchema },
  );
}
