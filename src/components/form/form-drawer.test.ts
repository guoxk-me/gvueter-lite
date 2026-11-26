import { afterEach, expect, test, vi } from 'vite-plus/test';
import { mount, flushPromises } from '@vue/test-utils';
import { type Component } from 'vue';
import FormDrawer from './FormDrawer.vue';
import type { FormHandle, GuardOutcome } from './types';

const wrappers: ReturnType<typeof mount>[] = [];
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});

interface Editor extends FormHandle {
  requestClose: () => Promise<GuardOutcome>;
}

function fixture(
  load: (context: { mode: 'edit'; id: string }) => Promise<{ name: string }>,
  submit = vi.fn(async () => 'saved'),
) {
  const wrapper = mount(FormDrawer as Component, {
    attachTo: document.body,
    props: {
      open: true,
      context: { mode: 'edit', id: '1' },
      title: '抽屉编辑',
      side: 'right',
      fields: [{ name: 'name', label: '姓名', control: 'input' }],
      load,
      submit,
    },
  });
  wrappers.push(wrapper);
  return { wrapper, handle: wrapper.vm as unknown as Editor, submit };
}

test('FormDrawer shares loading gate, stale read isolation, context snapshot, and retry', async () => {
  let oldRead!: (values: { name: string }) => void;
  const load = vi.fn((context: { id: string }) =>
    context.id === '1'
      ? new Promise<{ name: string }>((resolve) => {
          oldRead = resolve;
        })
      : Promise.resolve({ name: 'drawer-second' }),
  );
  const { wrapper, handle, submit } = fixture(load);
  await flushPromises();
  expect(document.querySelector('[data-slot="sheet-content"]')?.getAttribute('data-side')).toBe(
    'right',
  );
  expect(await handle.submit()).toEqual({ status: 'not-executed' });
  await handle.requestClose();
  await wrapper.setProps({ open: false });
  await wrapper.setProps({ open: true, context: { mode: 'edit', id: '2' } });
  await flushPromises();
  oldRead({ name: 'stale' });
  await flushPromises();
  expect(document.querySelector('input')?.value).toBe('drawer-second');
  await wrapper.setProps({ context: { mode: 'edit', id: '3' } });
  await handle.submit();
  expect(submit).toHaveBeenCalledWith({ name: 'drawer-second' }, { mode: 'edit', id: '2' });
});

test('FormDrawer protects unsaved drafts on close and supports retry after load failure', async () => {
  const load = vi
    .fn()
    .mockRejectedValueOnce(new Error('drawer load failed'))
    .mockResolvedValue({ name: 'loaded' });
  const { handle } = fixture(load);
  await flushPromises();
  expect(document.body.textContent).toContain('drawer load failed');
  [...document.querySelectorAll('button')]
    .find((button) => button.textContent?.includes('重试读取'))!
    .click();
  await flushPromises();

  const input = document.querySelector('input')!;
  input.value = 'edited';
  input.dispatchEvent(new Event('input'));
  await flushPromises();

  const closing = handle.requestClose();
  await flushPromises();
  [...document.querySelectorAll('button')]
    .find((button) => button.textContent === '继续编辑')!
    .click();
  expect(await closing).toEqual({ status: 'cancelled' });
  expect(document.querySelector('input')?.value).toBe('edited');
});
