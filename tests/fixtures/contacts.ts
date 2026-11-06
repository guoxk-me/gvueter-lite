import { createApp, shallowRef } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { Toaster, toast } from 'vue-sonner';
import { h } from 'vue';
import { createQueryRuntime, queryRuntimeKey, type QueryIdentity } from '../../src/query/runtime';
import { startMocks } from '../../src/mocks/browser';
import ContactsPage from '../../src/pages/system/contacts/ContactsPage.vue';
import '../../src/styles/main.css';
import 'vue-sonner/style.css';

// AI modified: the original CRUD regression remains runnable without exposing it as an application route.
await startMocks();
const identity = shallowRef<QueryIdentity | null>({
  accountId: 'example-user',
  context: 'example-session',
});
const runtime = createQueryRuntime({
  identity,
  storage: sessionStorage,
  notify: (message, tone = 'error') => toast[tone](message),
});
createApp({ render: () => [h(ContactsPage), h(Toaster)] })
  .provide(queryRuntimeKey, runtime)
  .use(VueQueryPlugin, { queryClient: runtime.client })
  .mount('#app');
