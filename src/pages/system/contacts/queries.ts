import type { QueryClient } from '@tanstack/vue-query';
import type { TableQuery, TableRequest } from '@/components/table';
import { contactKeys, readContact, readContacts } from '@/api/contacts';
import type {
  Contact,
  ContactContext,
  ContactFormValues,
  ContactSearch,
} from '@/api/contacts/contracts';

// AI modified: query composition stays beside the page; resource transport does not depend on UI.
export function contactListQuery(
  identity: string,
  request: TableRequest<ContactSearch, undefined>,
) {
  return {
    queryKey: [...contactKeys.lists(identity), request],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      readContacts(
        {
          ...request.search,
          page: request.page,
          pageSize: request.pageSize,
          sortBy: request.sort?.field,
          sortOrder: request.sort?.direction,
        },
        signal,
      ),
  } satisfies TableQuery<Contact>;
}
export async function loadContact(
  client: QueryClient,
  identity: string,
  context: ContactContext,
): Promise<ContactFormValues> {
  if (context.mode === 'create') return { name: '', email: '', enabled: true };
  const contact = await client.fetchQuery({
    queryKey: contactKeys.detail(identity, context.id),
    queryFn: ({ signal }) => readContact(context.id, signal),
  });
  return { name: contact.name, email: contact.email, enabled: contact.enabled };
}
