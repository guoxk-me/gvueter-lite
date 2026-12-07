import { apiClient } from '../client';
import {
  contactPageSchema,
  contactSchema,
  verificationSchema,
  type ContactContext,
  type ContactFormValues,
  type ContactSearch,
} from './contracts';

export * from './contracts';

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
  return apiClient.get('/contacts', { params: { ...params }, signal, schema: contactPageSchema });
}
export function readContact(id: string, signal?: AbortSignal) {
  return apiClient.get(`/contacts/${encodeURIComponent(id)}`, { signal, schema: contactSchema });
}
export function saveContact(
  input: { values: ContactFormValues; context: ContactContext },
  operationId: string,
) {
  // AI modified: keep the demo's two write routes explicit for contract checks.
  const payload = {
    name: input.values.name,
    email: input.values.email,
    enabled: input.values.enabled,
  };
  const options = { headers: { 'X-Operation-Id': operationId }, schema: contactSchema };
  if (input.context.mode === 'create') return apiClient.post('/contacts', payload, options);
  return apiClient.patch(`/contacts/${encodeURIComponent(input.context.id)}`, payload, options);
}
export function verifyContact(operationId: string) {
  return apiClient.get(`/operations/${encodeURIComponent(operationId)}`, {
    schema: verificationSchema,
  });
}
