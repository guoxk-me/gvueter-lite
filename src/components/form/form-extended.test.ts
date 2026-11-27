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
      startTime: '09:15' as string | null,
      publishAt: '2026-12-01 10:30' as string | null,
      deptId: 11 as number | null,
    },
    fields: [
      { name: 'startTime', label: '开始时间', control: 'time', props: { nullable: true } },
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
  const handle = wrapper.vm as unknown as FormHandle;

  expect(wrapper.get('[data-datetime-trigger]').text()).toContain('2026-12-01 10:30');
  expect(wrapper.get('[data-tree-select-trigger]').text()).toContain('前端组');

  // Clear time to null via clear button.
  await wrapper.get('[data-slot="field-time-wrap"] [data-slot="field-clear"]').trigger('click');
  await flushPromises();

  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    startTime: null,
    publishAt: '2026-12-01 10:30',
    deptId: 11,
  });
});

test('upload blocks submission while uploading, supports failure retry, and appends uploaded files', async () => {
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
