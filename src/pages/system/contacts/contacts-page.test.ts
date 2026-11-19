// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { expect, test } from 'vite-plus/test';
import { createQueryRuntime, queryRuntimeKey, type QueryIdentity } from '../../../query/runtime';
import { contactKeys } from '../../../api/contacts';
import ContactsPage from './ContactsPage.vue';

// AI modified: the preserved contact test uses real page composition and seeded cache without enabling HTTP mocks.
test('contact page retains editing independently of the application shell', async () => {
  const identity = shallowRef<QueryIdentity | null>({
    accountId: 'test-user',
    context: 'test-session',
  });
  const runtime = createQueryRuntime({ identity, notify: () => undefined });
  runtime.client.setQueryData(
    [
      ...contactKeys.lists('test-session'),
      {
        search: { keyword: '', enabledOnly: false },
        page: 1,
        pageSize: 20,
        sort: null,
      },
    ],
    {
      records: [{ id: 'contact-1', name: '测试联系人', email: 'test@test.invalid', enabled: true }],
      total: 1,
    },
  );
  const wrapper = mount(ContactsPage, {
    global: {
      provide: { [queryRuntimeKey as symbol]: runtime },
      plugins: [[VueQueryPlugin, { queryClient: runtime.client }]],
      stubs: {
        MockControls: true,
        Toaster: true,
        FormDialog: {
          props: ['open'],
          template: '<div v-if="open" role="dialog">新增联系人</div>',
        },
      },
    },
  });
  try {
    await flushPromises();
    expect(wrapper.get('h1').text()).toBe('联系人');
    expect(wrapper.text()).toContain('测试联系人');
    const button = wrapper.findAll('button').find((entry) => entry.text() === '新增联系人');
    expect(button).toBeDefined();
    await button!.trigger('click');
    expect(wrapper.get('[role="dialog"]').text()).toBe('新增联系人');
  } finally {
    wrapper.unmount();
    runtime.dispose();
  }
});
