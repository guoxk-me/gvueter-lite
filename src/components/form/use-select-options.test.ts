import { expect, test, vi } from 'vite-plus/test';
import { computed, defineComponent, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { useSelectOptions } from './use-select-options';
import type { SelectListOptionsSource } from './types';

test('disabled async select options do not stay stuck in loading state', () => {
  const queryClient = new QueryClient();
  const queryFn = vi.fn(async () => [{ label: 'Alpha', value: 'a' }]);
  const source: SelectListOptionsSource<string, { parent: string | null }> = {
    mode: 'list',
    query: ({ values }) => ({
      queryKey: ['cascading-options', values.parent],
      enabled: Boolean(values.parent),
      queryFn,
    }),
  };

  let captured: ReturnType<typeof useSelectOptions> | undefined;
  const Host = defineComponent({
    setup() {
      captured = useSelectOptions({
        staticOptions: computed(() => undefined),
        optionsSource: computed(() => source),
        formValues: computed<Readonly<Record<string, unknown>>>(() => ({ parent: null })),
        selectedRawValues: computed(() => []),
        searchTerm: ref(''),
        isOpen: ref(true),
        isComposing: ref(false),
        disabled: computed(() => false),
        readonly: computed(() => false),
        fallbackErrorText: computed(() => 'Load failed'),
      });
      return () => null;
    },
  });

  const wrapper = mount(Host, {
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
  });
  try {
    expect(queryFn).not.toHaveBeenCalled();
    expect(captured?.isLoading.value).toBe(false);
    expect(captured?.isError.value).toBe(false);
  } finally {
    wrapper.unmount();
    queryClient.clear();
  }
});
