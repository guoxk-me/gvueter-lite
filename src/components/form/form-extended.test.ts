import { afterEach, expect, test, vi } from 'vite-plus/test';
import { mount, flushPromises } from '@vue/test-utils';
import { type Component } from 'vue';
import { z } from 'zod';
import SchemaForm from './SchemaForm.vue';
import type { FormHandle, TreeOptionNode, UploadedFileItem } from './types';

const wrappers: ReturnType<typeof mount>[] = [];
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
  document.body.innerHTML = '';
});

function form(props: Record<string, unknown>) {
  const wrapper = mount(SchemaForm as Component, { attachTo: document.body, props });
  wrappers.push(wrapper);
  return wrapper;
}

test('radio-group, checkbox-group, slider, tags-input, and pin-input preserve exact values', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      level: 1 as number | null,
      channels: ['email'] as string[],
      ratio: 40,
      tags: ['vue'],
      code: '1234',
    },
    fields: [
      {
        name: 'level',
        label: '级别',
        control: 'radio-group',
        props: {
          variant: 'card',
          options: [
            { label: '一级', value: 1, description: '默认' },
            { label: '二级', value: 2 },
          ],
        },
      },
      {
        name: 'channels',
        label: '渠道',
        control: 'checkbox-group',
        props: {
          showSelectAll: true,
          options: [
            { label: '邮件', value: 'email' },
            { label: '站内信', value: 'inbox' },
          ],
        },
      },
      {
        name: 'ratio',
        label: '比例',
        control: 'slider',
        props: { min: 0, max: 100, step: 10, unit: '%' },
      },
      {
        name: 'tags',
        label: '标签',
        control: 'tags-input',
        props: { max: 4, clearable: true },
      },
      {
        name: 'code',
        label: '验证码',
        control: 'pin-input',
        props: { length: 4, type: 'number' },
      },
    ],
    protectReset: false,
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;

  // Select second radio (numeric 2).
  const radios = wrapper.findAll('[role="radio"]');
  await radios[1]!.trigger('click');
  await flushPromises();

  // Click select-all in checkbox-group.
  await wrapper
    .findAll('button')
    .find((btn) => btn.text() === '全选')!
    .trigger('click');
  await flushPromises();

  // Slider displays value with unit.
  expect(wrapper.get('[data-slot="slider-value"]').text()).toBe('40%');

  // Clear tags via clearable button.
  await wrapper.get('[data-slot="field-clear"]').trigger('click');
  await flushPromises();

  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    level: 2,
    channels: ['email', 'inbox'],
    ratio: 40,
    tags: [],
    code: '1234',
  });
});

test('time, datetime, and tree-select preserve string/number types and support onlyLeaf and clearing', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const treeNodes: readonly TreeOptionNode<number>[] = [
    {
      label: '研发部',
      value: 1,
      children: [
        { label: '前端组', value: 11 },
        { label: '后端组', value: 12 },
      ],
    },
  ];
  const wrapper = form({
    initialValues: {
      startTime: null as string | null,
      publishAt: '2026-12-01 10:30' as string | null,
      deptId: 11 as number | null,
    },
    fields: [
      { name: 'startTime', label: '开始时间', control: 'time' },
      { name: 'publishAt', label: '发布时间', control: 'datetime', props: { nullable: true } },
      {
        name: 'deptId',
        label: '部门',
        control: 'tree-select',
        props: { nodes: treeNodes, onlyLeaf: true, nullable: true },
      },
    ],
    protectReset: false,
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;

  expect(wrapper.get('[data-datetime-trigger]').text()).toContain('2026-12-01 10:30');
  expect(wrapper.get('[data-tree-select-trigger]').text()).toContain('前端组');

  expect(handle.syncField('startTime', '09:15')).toBe(true);
  await flushPromises();
  // AI modified: clearing an initially null time preserves its type without a nullable prop.
  await wrapper.get('[data-slot="field-time-wrap"] [data-slot="field-clear"]').trigger('click');
  await flushPromises();

  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    startTime: null,
    publishAt: '2026-12-01 10:30',
    deptId: 11,
  });
});

test.each([
  ['date', '2026-12-01'],
  ['datetime', '2026-12-01 10:30'],
] as const)('clearing an initially null %s restores null', async (control, selection) => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { when: null },
    fields: [{ name: 'when', label: '日期', control, props: { clearLabel: '清除日期选择' } }],
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;
  expect(handle.syncField('when', selection)).toBe(true);
  await flushPromises();
  await wrapper.get('[data-' + control + '-trigger]').trigger('click');
  await flushPromises();
  const clear = [
    ...document.querySelectorAll<HTMLButtonElement>('[data-' + control + '-popup] button'),
  ].find((button) => button.textContent?.trim() === '清除日期选择');
  expect(clear).toBeDefined();
  clear!.click();
  await flushPromises();
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ when: null });
});

test('upload blocks submission while uploading and appends uploaded files', async () => {
  let resolveUpload!: (item: UploadedFileItem) => void;
  const upload = vi.fn(
    () =>
      new Promise<UploadedFileItem>((resolve) => {
        resolveUpload = resolve;
      }),
  );
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { files: [] as UploadedFileItem[] },
    fields: [
      {
        name: 'files',
        label: '附件',
        control: 'upload',
        props: { upload, maxSize: 1024, maxCount: 2 },
      },
    ],
    protectReset: false,
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;

  // Trigger file selection via FileUploadTrigger.
  const input = wrapper.get('input[type="file"]').element as HTMLInputElement;
  const smallFile = new File(['hello'], 'doc.txt', { type: 'text/plain' });
  Object.defineProperty(input, 'files', { value: [smallFile], configurable: true });
  input.dispatchEvent(new Event('change'));
  await flushPromises();

  // While upload is in flight, submit must be blocked with pending error.
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(wrapper.text()).toContain('仍有文件正在上传中');
  expect(save).not.toHaveBeenCalled();

  // Complete upload -> file appears in list and submit succeeds.
  resolveUpload({ id: 'u1', name: 'doc.txt', size: 5 });
  await flushPromises();
  expect(wrapper.text()).toContain('doc.txt');
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    files: [{ id: 'u1', name: 'doc.txt', size: 5 }],
  });
});

// AI modified: cover concurrent completion and late callbacks after a discarded upload draft.
test('upload keeps same-tick completions and discards an in-flight upload on reset', async () => {
  const uploads: { signal: AbortSignal; resolve: (file: UploadedFileItem) => void }[] = [];
  const upload = (_file: File, { signal }: { signal: AbortSignal }) =>
    new Promise<UploadedFileItem>((resolve) => uploads.push({ signal, resolve }));
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { files: [] },
    fields: [{ name: 'files', label: '附件', control: 'upload', props: { upload } }],
    protectReset: false,
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;
  const input = wrapper.get('input[type="file"]').element as HTMLInputElement;
  function selectFiles(...names: string[]) {
    Object.defineProperty(input, 'files', {
      value: names.map((name) => new File(['file'], name)),
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
  }

  selectFiles('first.txt', 'second.txt');
  const firstFile = { id: '1', name: 'first.txt' };
  const secondFile = { id: '2', name: 'second.txt' };
  uploads[0]!.resolve(firstFile);
  uploads[1]!.resolve(secondFile);
  await flushPromises();
  expect(await handle.submit()).toEqual({
    status: 'success',
    saved: { files: [firstFile, secondFile] },
  });

  selectFiles('late.txt');
  const reset = handle.reset();
  uploads[2]!.resolve({ id: '3', name: 'late.txt' });
  expect(await reset).toEqual({ status: 'completed' });
  await flushPromises();
  expect(uploads[2]!.signal.aborted).toBe(true);
  expect(await handle.submit()).toEqual({ status: 'success', saved: { files: [] } });
});

test('field-array adds, reorders, removes rows and validates per-row Zod rules', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      items: [{ title: '第一项', count: 2 as number | null }],
    },
    fields: [
      {
        name: 'items',
        label: '明细列表',
        control: 'field-array',
        props: {
          minItems: 1,
          maxItems: 3,
          sortable: true,
          createItem: () => ({ title: '', count: 1 as number | null }),
          itemFields: [
            {
              name: 'title',
              label: '名称',
              control: 'input',
              rule: z.string().min(1, '名称必填'),
            },
            { name: 'count', label: '数量', control: 'number' },
          ],
        },
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;

  // Add second item with empty title -> per-row validation blocks submit.
  await wrapper.get('[data-slot="array-add"]').trigger('click');
  await flushPromises();
  expect(wrapper.findAll('[data-slot="field-array-item"]')).toHaveLength(2);
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(wrapper.text()).toContain('名称必填');
  expect(document.activeElement).toBe(wrapper.findAll('input[id$="-title"]')[1]!.element);
  expect(save).not.toHaveBeenCalled();

  // Fill second item title and move it up to first position.
  const inputs = wrapper.findAll('input[id$="-title"]');
  await inputs[1]!.setValue('第二项');
  await flushPromises();
  await wrapper.findAll('[data-slot="array-move-up"]')[1]!.trigger('click');
  await flushPromises();

  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    items: [
      { title: '第二项', count: 1 },
      { title: '第一项', count: 2 },
    ],
  });
});

// AI modified: exercise the row draft and focus through the real nested number control.
test('field-array keeps an invalid number with its row and blocks stale submission', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      rows: [
        { count: 12, score: 40 },
        { count: 7, score: 60 },
      ],
    },
    fields: [
      {
        name: 'rows',
        label: '明细',
        control: 'field-array',
        props: {
          createItem: () => ({ count: null, score: 0 }),
          itemFields: [
            { name: 'count', label: '数量', control: 'number' },
            { name: 'score', label: '评分', control: 'slider' },
          ],
        },
      },
    ],
    protectReset: false,
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;
  expect(wrapper.findAll('[role="slider"]')).toHaveLength(2);
  await wrapper.findAll<HTMLInputElement>('input[role="spinbutton"]')[0]!.setValue('12.');
  expect(handle.isDirty).toBe(true);
  await wrapper.findAll('[data-slot="array-move-down"]')[0]!.trigger('click');
  const numbers = wrapper.findAll<HTMLInputElement>('input[role="spinbutton"]');
  expect(numbers.map((input) => input.element.value)).toEqual(['7', '12.']);
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(document.activeElement).toBe(numbers[1]!.element);
  expect(save).not.toHaveBeenCalled();

  await wrapper.findAll('[data-slot="array-remove"]')[1]!.trigger('click');
  expect(await handle.submit()).toEqual({
    status: 'success',
    saved: { rows: [{ count: 7, score: 60 }] },
  });
  await handle.reset();
  expect(
    wrapper
      .findAll<HTMLInputElement>('input[role="spinbutton"]')
      .map((input) => input.element.value),
  ).toEqual(['12', '7']);
});

test('richtext control mounts Tiptap editor and submits HTML content', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { body: '<p>初始正文</p>' },
    fields: [
      {
        name: 'body',
        label: '正文',
        control: 'richtext',
        rule: z.string().min(1, '正文必填'),
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;
  await vi.dynamicImportSettled();
  await flushPromises();

  expect(wrapper.find('[data-slot="richtext-toolbar"]').exists()).toBe(true);
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ body: '<p>初始正文</p>' });
});

test('checkbox-group preserves pre-selected disabled options on selectAll and clearAll, and fieldset places legend directly', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { channels: ['sms'] },
    groups: [{ id: 'notify', title: '通知设置', description: '选择渠道' }],
    fields: [
      {
        name: 'channels',
        label: '渠道',
        group: 'notify',
        control: 'checkbox-group',
        props: {
          showSelectAll: true,
          options: [
            { label: '站内信', value: 'inbox' },
            { label: '邮件', value: 'email' },
            { label: '短信', value: 'sms', disabled: true },
          ],
        },
      },
    ],
    protectReset: false,
    submit: save,
  });
  await flushPromises();
  const fieldset = wrapper.get('fieldset[data-group-id="notify"]');
  expect(fieldset.element.firstElementChild?.tagName).toBe('LEGEND');

  const clearButton = wrapper
    .findAll('button')
    .find((button) => button.text().includes('清空') || button.text().includes('Clear'))!;
  expect(clearButton.attributes('disabled')).toBeDefined();

  const selectAllButton = wrapper
    .findAll('button')
    .find((button) => button.text().includes('全选') || button.text().includes('Select all'))!;
  await selectAllButton.trigger('click');
  await flushPromises();
  const handle = wrapper.vm as unknown as FormHandle;
  expect(await handle.submit()).toEqual({
    status: 'success',
    saved: { channels: ['inbox', 'email', 'sms'] },
  });

  await clearButton.trigger('click');
  await flushPromises();
  expect(await handle.submit()).toEqual({
    status: 'success',
    saved: { channels: ['sms'] },
  });
});

test('cascader rejects partial or foreign numeric paths and datetime ranges compare seconds', async () => {
  const save = vi.fn(async (booking: unknown) => booking);
  const wrapper = form({
    initialValues: { room: [], period: { start: null, end: null } },
    fields: [
      {
        name: 'room',
        label: 'Room',
        control: 'cascader',
        props: {
          nodes: [
            { value: 1, label: 'East', children: [{ value: 10, label: 'Hall' }] },
            {
              value: 2,
              label: 'West',
              children: [
                { value: 11, label: 'Office' },
                { value: 12, label: 'Closed', disabled: true },
              ],
            },
          ],
        },
      },
      { name: 'period', label: 'Period', control: 'datetime-range' },
    ],
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;
  expect(handle.syncField('room', ['1', '10'])).toBe(false);
  for (const path of [[1], [2, 10], [2, 12], [1, 10, 11]]) {
    expect(handle.syncField('room', path)).toBe(true);
    expect(await handle.validate()).toBe(false);
  }
  expect(handle.syncField('room', [1, 10])).toBe(true);
  expect(
    handle.syncField('period', { start: '2026-12-01T14:20:51', end: '2026-12-01 14:20:50' }),
  ).toBe(true);
  expect((await handle.submit()).status).toBe('validation-failed');
  expect(save).not.toHaveBeenCalled();
  const period = { start: '2026-12-01T14:20:00', end: '2026-12-01 14:20' };
  expect(handle.syncField('period', period)).toBe(true);
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenCalledWith({ room: [1, 10], period });
  expect(handle.syncField('period', { start: 10, end: 20 })).toBe(false);
});
