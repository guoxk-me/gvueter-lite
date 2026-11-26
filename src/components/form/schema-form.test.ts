import { afterEach, expect, test, vi } from 'vite-plus/test';
import { mount, flushPromises } from '@vue/test-utils';
import { type Component, h, nextTick } from 'vue';
import { z } from 'zod';
import SchemaForm from './SchemaForm.vue';
import type { FieldContext, FormHandle } from './types';
import { ApiError } from '@/http/api-error';
const wrappers: ReturnType<typeof mount>[] = [];
afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  document.body.innerHTML = '';
});
function form(props: Record<string, unknown>) {
  const wrapper = mount(SchemaForm as Component, { attachTo: document.body, props });
  wrappers.push(wrapper);
  return wrapper;
}
const fields = [
  { name: 'name', label: '姓名', control: 'input', rule: z.string().min(1, '必填') },
  { name: 'enabled', label: '启用', control: 'switch' },
] as const;
test('validation focuses editable errors and false survives submission', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({ initialValues: { name: '', enabled: false }, fields, submit: save });
  const handle = wrapper.vm as unknown as FormHandle;
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(save).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(wrapper.get('input').element);
  await wrapper.get('input').setValue('新姓名');
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenCalledWith({ name: '新姓名', enabled: false });
  expect(handle.isDirty).toBe(false);
});
test('conditional fields omit nested values while readonly values remain', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { name: 'old', enabled: false, profile: { hidden: '', locked: 'read' } },
    fields: [
      ...fields,
      {
        name: 'profile.hidden',
        label: '隐藏',
        control: 'input',
        hidden: true,
        rule: z.string().min(1),
      },
      {
        name: 'profile.locked',
        label: '只读',
        control: 'input',
        readonly: true,
        rule: z.string().min(10),
      },
    ],
    submit: save,
  });
  expect((await (wrapper.vm as unknown as FormHandle).submit()).status).toBe('success');
  expect(save).toHaveBeenCalledWith({ name: 'old', enabled: false, profile: { locked: 'read' } });
});
test('failed save retains draft and only clears the edited server field error', async () => {
  const wrapper = form({
    initialValues: { name: 'old', enabled: true },
    fields,
    submit: async () => {
      throw new ApiError({
        message: 'bad',
        kind: 'http',
        status: 422,
        code: 'INVALID',
        fieldErrors: {
          name: '名称冲突',
          enabled: '状态不允许',
        },
      });
    },
  });
  const handle = wrapper.vm as unknown as FormHandle;
  await wrapper.get('input').setValue('draft');
  await handle.submit();
  await nextTick();
  expect(wrapper.text()).toContain('名称冲突');
  expect(document.activeElement).toBe(wrapper.get('input').element);
  expect(wrapper.text()).toContain('状态不允许');
  await wrapper.get('input').setValue('different');
  expect(wrapper.text()).not.toContain('名称冲突');
  expect(wrapper.text()).toContain('状态不允许');
  expect(handle.isDirty).toBe(true);
});
test('submission locks input and rejects duplicates; reset requires confirmation', async () => {
  let finish!: (saved: string) => void;
  const save = vi.fn(
    () =>
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
  );
  const wrapper = form({ initialValues: { name: 'old', enabled: true }, fields, submit: save });
  const handle = wrapper.vm as unknown as FormHandle;
  await wrapper.get('input').setValue('changed');
  const resetting = handle.reset();
  await flushPromises();
  const cancel = [...document.querySelectorAll('button')].find(
    (button) => button.textContent === '继续编辑',
  )!;
  cancel.click();
  expect(await resetting).toEqual({ status: 'cancelled' });
  expect(wrapper.get('input').element).toHaveProperty('value', 'changed');
  const saving = handle.submit();
  await flushPromises();
  expect(wrapper.get('input').attributes('disabled')).toBeDefined();
  expect(await handle.submit()).toEqual({ status: 'not-executed' });
  expect(await handle.reset()).toEqual({ status: 'blocked' });
  finish('done');
  await saving;
  expect(save).toHaveBeenCalledOnce();
});
test('accepted reset restores the snapshot; unknown outcome cannot be replayed in the same editor', async () => {
  const save = vi.fn(async () => {
    throw new ApiError({ message: '结果待确认', kind: 'unknown' });
  });
  const wrapper = form({ initialValues: { name: 'old', enabled: true }, fields, submit: save });
  const handle = wrapper.vm as unknown as FormHandle;
  await wrapper.get('input').setValue('changed');
  const resetting = handle.reset();
  await flushPromises();
  [...document.querySelectorAll('button')]
    .find((button) => button.textContent === '放弃修改')!
    .click();
  expect(await resetting).toEqual({ status: 'completed' });
  await flushPromises();
  expect(wrapper.get('input').element).toHaveProperty('value', 'old');
  expect((await handle.submit()).status).toBe('unknown');
  await handle.reset();
  expect((await handle.submit()).status).toBe('not-executed');
  expect(save).toHaveBeenCalledOnce();
});

test('explicit hidden and disabled submission overrides retain empty strings and false without coercion', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { name: '', enabled: false, other: 'mixed' },
    fields: [
      { name: 'name', label: '隐藏', control: 'input', hidden: true, submitWhenHidden: true },
      {
        name: 'enabled',
        label: '禁用',
        control: 'switch',
        disabled: true,
        submitWhenDisabled: true,
      },
      {
        name: 'other',
        label: '文本',
        control: 'input',
        rule: z.string().transform((text) => text.toUpperCase()),
      },
    ],
    submit: save,
  });
  await (wrapper.vm as unknown as FormHandle).submit();
  expect(save).toHaveBeenCalledWith({ name: '', enabled: false, other: 'mixed' });
});

test('field slots share focus and unfinished-input protection and take priority over render', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const render = vi.fn(() => h('span', 'fallback'));
  let extension!: FieldContext<string>;
  const wrapper = mount(SchemaForm as Component, {
    attachTo: document.body,
    props: {
      initialValues: { name: 'initial' },
      fields: [{ name: 'name', label: 'Name', control: 'input', render }],
      submit: save,
    },
    slots: {
      'field-name': (scope: FieldContext<string>) => {
        extension = scope;
        return h('input', {
          id: scope.inputId,
          value: scope.value,
          disabled: scope.disabled,
          readonly: scope.readonly,
          'aria-describedby': scope.errorId,
          onBlur: scope.blur,
          onInput: (event: Event) => scope.update((event.target as HTMLInputElement).value),
          ref: (element: unknown) =>
            scope.registerFocus(element instanceof HTMLElement ? () => element.focus() : undefined),
        });
      },
    },
  });
  wrappers.push(wrapper);
  const handle = wrapper.vm as unknown as FormHandle;
  expect(render).not.toHaveBeenCalled();
  extension.setDraftPending(true);
  expect(handle.isDirty).toBe(true);
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(save).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(wrapper.get('input').element);
  extension.setDraftPending(false);
  await wrapper.get('input').setValue('');
  await handle.submit();
  expect(save).toHaveBeenCalledWith({ name: '' });
});

// AI modified: single-condition removal must not submit or discard neighboring drafts.
test('restoring a hidden nested field clears only its value and dirty baseline', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { keyword: '', filters: { owner: '' } },
    fields: [
      { name: 'keyword', label: '关键词', control: 'input' },
      { name: 'filters.owner', label: '负责人', control: 'input', submitWhenHidden: true },
    ],
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;
  await wrapper.findAll('input')[0]!.setValue('applied');
  await wrapper.findAll('input')[1]!.setValue('林安');
  await handle.submit();
  await wrapper.findAll('input')[0]!.setValue('draft');
  await wrapper.setProps({
    fields: [
      { name: 'keyword', label: '关键词', control: 'input' },
      {
        name: 'filters.owner',
        label: '负责人',
        control: 'input',
        hidden: true,
        submitWhenHidden: true,
      },
    ],
  });
  await wrapper.setProps({ protectReset: true });
  expect(handle.restoreField('filters.owner')).toBe(false);
  await wrapper.setProps({ protectReset: false });
  expect(handle.restoreField('filters.owner')).toBe(true);
  expect(handle.restoreField('__proto__.polluted')).toBe(false);
  expect(handle.restoreField('missing')).toBe(false);
  expect(handle.isDirty).toBe(true);
  expect(wrapper.get('input').element.value).toBe('draft');
  expect(save).toHaveBeenCalledTimes(1);
  await wrapper.get('input').setValue('applied');
  expect(handle.isDirty).toBe(false);
  await handle.submit();
  expect(save).toHaveBeenLastCalledWith({ keyword: 'applied', filters: { owner: '' } });
});

test('built-in select, array multi-select and date controls render, sync, restore and submit cleanly', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { status: '', tags: [] as string[], updatedOn: '', period: '' },
    fields: [
      {
        name: 'status',
        label: '状态',
        control: 'select',
        props: {
          options: [
            { label: '进行中', value: 'active' },
            { label: '已归档', value: 'archived' },
          ],
        },
      },
      {
        name: 'tags',
        label: '标签',
        control: 'select',
        props: {
          options: [
            { label: '核心', value: 'core' },
            { label: '加急', value: 'urgent' },
          ],
          multiple: true,
        },
      },
      { name: 'updatedOn', label: '更新日期', control: 'date' },
      { name: 'period', label: '创建区间', control: 'date-range' },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;
  expect(wrapper.findAll('[role="combobox"]')).toHaveLength(2);
  expect(wrapper.findAll('[data-date-trigger]')).toHaveLength(2);
  expect(handle.syncField('status', 'active')).toBe(true);
  expect(handle.syncField('tags', ['core', 'urgent'])).toBe(true);
  expect(handle.syncField('tags', 'invalid-non-array')).toBe(false);
  expect(handle.syncField('updatedOn', '2026-11-16')).toBe(true);
  expect(handle.syncField('period', '2026-11-10 至 2026-11-12')).toBe(true);
  await flushPromises();
  const multiTrigger = wrapper.findAll('[role="combobox"]')[1]!;
  expect(multiTrigger.text()).toContain('核心');
  expect(multiTrigger.get('[data-slot="select-overflow-badge"]').text()).toBe('+1');
  expect(multiTrigger.attributes('title')).toBe('核心、加急');
  await handle.submit();
  expect(save).toHaveBeenLastCalledWith({
    status: 'active',
    tags: ['core', 'urgent'],
    updatedOn: '2026-11-16',
    period: '2026-11-10 至 2026-11-12',
  });
  expect(handle.restoreField('tags')).toBe(true);
  await flushPromises();
  await handle.submit();
  expect(save).toHaveBeenLastCalledWith({
    status: 'active',
    tags: [],
    updatedOn: '2026-11-16',
    period: '2026-11-10 至 2026-11-12',
  });
});

test('clearable inputs, searchable combobox select and number-range validation work cleanly', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      keyword: '',
      owner: '',
      amountRange: { min: null as number | null, max: null as number | null },
    },
    fields: [
      { name: 'keyword', label: '关键词', control: 'input', props: { clearable: true } },
      {
        name: 'owner',
        label: '负责人',
        control: 'select',
        props: { options: ['林安', '陈晨', '周宁'], searchable: true },
      },
      {
        name: 'amountRange',
        label: '订单金额',
        control: 'number-range',
        props: { prefix: '¥', minPlaceholder: '最低金额', maxPlaceholder: '最高金额' },
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;

  // Empty clearable input renders no clear button so tab order stays untouched.
  expect(wrapper.find('[data-slot="field-clear"]').exists()).toBe(false);
  const keywordInput = wrapper.get('input[id$="-keyword"]');
  await keywordInput.setValue('alpha');
  const clearKeyword = wrapper.get('button[aria-label="清空输入"]');
  await clearKeyword.trigger('click');
  expect((keywordInput.element as HTMLInputElement).value).toBe('');
  expect(wrapper.find('button[aria-label="清空输入"]').exists()).toBe(false);

  // Searchable combobox trigger renders with combobox role and syncs values cleanly.
  const ownerTrigger = wrapper.get('[role="combobox"][data-searchable="true"]');
  expect(ownerTrigger.text()).toContain('全部');
  expect(handle.syncField('owner', '陈晨')).toBe(true);
  await flushPromises();
  expect(ownerTrigger.text()).toContain('陈晨');

  // Number-range rejects min > max and submits valid bounds cleanly.
  const minInput = wrapper.get('input[data-range-bound="min"]');
  const maxInput = wrapper.get('input[data-range-bound="max"]');
  await minInput.setValue('6000');
  await maxInput.setValue('3000');
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(wrapper.text()).toContain('最小值不能大于最大值');
  expect(save).not.toHaveBeenCalled();

  await maxInput.setValue('9000');
  await flushPromises();
  const outcome = await handle.submit();
  expect(outcome.status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    keyword: '',
    owner: '陈晨',
    amountRange: { min: 6000, max: 9000 },
  });

  // Clearing number-range resets both bounds to null.
  await wrapper.get('button[aria-label="清空区间"]').trigger('click');
  await flushPromises();
  await handle.submit();
  expect(save).toHaveBeenLastCalledWith({
    keyword: '',
    owner: '陈晨',
    amountRange: { min: null, max: null },
  });
});
