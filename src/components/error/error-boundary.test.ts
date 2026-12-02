import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import { expect, it, vi } from 'vite-plus/test';
import ErrorBoundary from './ErrorBoundary.vue';
import {
  getRecentClientErrors,
  reportClientError,
  setClientErrorReporter,
} from '@/composables/use-error-reporter';
it('isolates a broken child, reports it once and remounts it on retry or route change', async () => {
  let broken = true;
  const callback = vi.fn();
  setClientErrorReporter(callback);
  const child = defineComponent({
    name: 'TestEditor',
    setup() {
      if (broken) throw Error('editor failed');
      return () => h('span', 'recovered');
    },
  });
  const wrapper = mount(ErrorBoundary, {
    props: { resetKey: 'editor' },
    slots: { default: () => h(child) },
  });
  try {
    await nextTick();
    expect(wrapper.find('[role=alert]').exists()).toBe(true);
    expect(callback).toHaveBeenCalledOnce();
    broken = false;
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '重试加载')!
      .trigger('click');
    expect(wrapper.text()).toContain('recovered');
    await wrapper.setProps({ resetKey: 'healthy' });
    expect(callback).toHaveBeenCalledOnce();
  } finally {
    wrapper.unmount();
    setClientErrorReporter();
  }
});
it('resets a failed page when the route changes', async () => {
  let broken = true;
  const child = defineComponent(() => {
    if (broken) throw Error('broken route');
    return () => h('span', 'next page');
  });
  const wrapper = mount(ErrorBoundary, {
    props: { resetKey: 'one' },
    slots: { default: () => h(child) },
  });
  try {
    await nextTick();
    expect(wrapper.find('[role=alert]').exists()).toBe(true);
    broken = false;
    await wrapper.setProps({ resetKey: 'two' });
    expect(wrapper.text()).toContain('next page');
  } finally {
    wrapper.unmount();
  }
});
it('bounds diagnostic history and isolates reporter failures', async () => {
  setClientErrorReporter(() => {
    throw Error('offline');
  });
  try {
    for (let i = 0; i < 24; i++) reportClientError(Error('test' + i), 'window');
    await nextTick();
    expect(getRecentClientErrors()).toHaveLength(20);
    expect(getRecentClientErrors().at(-1)?.message).toBe('test23');
  } finally {
    setClientErrorReporter();
  }
});
