import { mount } from '@vue/test-utils';
import { defineComponent, h, KeepAlive, nextTick, shallowRef } from 'vue';
import { expect, test } from 'vite-plus/test';
import { z } from 'zod';
import { providePageTab, provideTabLifecycle } from '../use-tab-lifecycle';
import { createWebMcpRuntime } from './runtime';
import { useWebMcpTools } from './use-webmcp-tool';

test('page tools follow KeepAlive, workspace lock, a local enabled switch and unmount', async () => {
  const active = shallowRef(true);
  const unlocked = shallowRef(true);
  const enabled = shallowRef(true);
  const runtime = createWebMcpRuntime({ registerTool() {} });
  const tools = ['selection', 'editor'].map((name) => ({
    name,
    description: name,
    inputSchema: z.strictObject({}),
    execute: () => ({}),
  }));
  const State = defineComponent({
    setup() {
      useWebMcpTools(tools, { enabled, runtime });
      return () => null;
    },
  });
  const Page = defineComponent({
    setup() {
      providePageTab('users');
      return () => h(State);
    },
  });
  const wrapper = mount(
    defineComponent({
      setup() {
        provideTabLifecycle(unlocked);
        return () => h(KeepAlive, () => (active.value ? h(Page) : null));
      },
    }),
  );
  expect(runtime.registeredNames.value).toEqual(['selection', 'editor']);
  unlocked.value = false;
  expect(runtime.registeredNames.value).toEqual([]);
  unlocked.value = true;
  active.value = false;
  await nextTick();
  expect(runtime.registeredNames.value).toEqual([]);
  active.value = true;
  await nextTick();
  expect(runtime.registeredNames.value).toHaveLength(2);
  enabled.value = false;
  expect(runtime.registeredNames.value).toEqual([]);
  enabled.value = true;
  wrapper.unmount();
  expect(runtime.registeredNames.value).toEqual([]);
});
