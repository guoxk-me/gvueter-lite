import { createHttpClient } from '@/http';
import {
  contactPageSchema,
  contactSchema,
  verificationSchema,
  type ContactContext,
  type ContactFormValues,
  type ContactSearch,
} from './contracts';

// AI modified: the application and development mocks share the same contact HTTP contract.
const http = createHttpClient({ baseURL: '/api', withCredentials: true });
export const contactKeys = {
  lists: (identity: string) => [identity, 'contacts', 'list'] as const,
  detail: (identity: string, id: string) => [identity, 'contacts', 'detail', id] as const,
};
export interface ContactListParams extends ContactSearch {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}
export function readContacts(params: ContactListParams, signal?: AbortSignal) {
  return http.get('/contacts', { params: { ...params }, signal, schema: contactPageSchema });
}
export function readContact(id: string, signal?: AbortSignal) {
  return http.get(`/contacts/${encodeURIComponent(id)}`, { signal, schema: contactSchema });
}
export function saveContact(
  input: { values: ContactFormValues; context: ContactContext },
  operationId: string,
) {
  const save = input.context.mode === 'create' ? http.post : http.patch;
  return save(
    input.context.mode === 'create'
      ? '/contacts'
      : `/contacts/${encodeURIComponent(input.context.id)}`,
    // AI modified: the resource constructs its DTO instead of forwarding arbitrary editor fields.
    { name: input.values.name, email: input.values.email, enabled: input.values.enabled },
    {
      headers: { 'X-Operation-Id': operationId },
      schema: contactSchema,
    },
  );
}
export function verifyContact(operationId: string) {
  return http.get(`/operations/${encodeURIComponent(operationId)}`, { schema: verificationSchema });
}
