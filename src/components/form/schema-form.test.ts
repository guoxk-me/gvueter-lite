import { afterEach, expect, test, vi } from 'vite-plus/test';
import { mount, flushPromises } from '@vue/test-utils';
import { shallowRef, type Component, h, nextTick } from 'vue';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { z } from 'zod';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import SchemaForm from './SchemaForm.vue';
import type {
  FieldContext,
  FormHandle,
  UploadedFileItem,
  SelectOptionsListResult,
  SelectOptionsSource,
} from './types';
import { ApiError } from '@/http/api-error';
const wrappers: ReturnType<typeof mount>[] = [];
afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  document.body.innerHTML = '';
});
function form(props: Record<string, unknown>, queryClient?: QueryClient) {
  const wrapper = mount(SchemaForm as Component, {
    attachTo: document.body,
    props,
    global: queryClient ? { plugins: [[VueQueryPlugin, { queryClient }]] } : undefined,
  });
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

test('opening a portalled searchable select does not mark its empty field invalid', async () => {
  const wrapper = form({
    initialValues: { choice: '' },
    fields: [
      {
        name: 'choice',
        label: '选择',
        control: 'select',
        props: { searchable: true, options: [{ label: '一', value: 'one' }] },
        rule: z.string().min(1, '请选择一项'),
      },
    ],
    submit: vi.fn(),
  });
  const trigger = wrapper.get<HTMLElement>('[role="combobox"]');
  trigger.element.focus();
  await trigger.trigger('click');
  await flushPromises();
  const search = document.querySelector<HTMLInputElement>('[data-combobox-popup] input');
  expect(search).not.toBeNull();
  search!.focus();
  await flushPromises();
  expect(wrapper.find('[role="alert"]').exists()).toBe(false);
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
      fields: [{ name: 'name', label: 'Name', control: 'custom', render }],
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
  await vi.dynamicImportSettled();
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

test('textarea, password toggle, and binary checkbox preserve exact values', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { bio: '', secret: '', agreed: false },
    fields: [
      {
        name: 'bio',
        label: '简介',
        control: 'textarea',
        props: { rows: 3, placeholder: '输入简介' },
      },
      {
        name: 'secret',
        label: '密码',
        control: 'password',
        rule: z.string().min(8, '至少 8 位'),
      },
      {
        name: 'agreed',
        label: '协议',
        control: 'checkbox',
        props: { text: '已阅读并同意' },
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;

  const passwordInput = wrapper.get('input[id$="-secret"]');
  expect(passwordInput.attributes('type')).toBe('password');
  const toggleBtn = wrapper.get('[data-slot="password-toggle"]');
  expect(toggleBtn.attributes('aria-pressed')).toBe('false');
  await toggleBtn.trigger('click');
  expect(passwordInput.attributes('type')).toBe('text');
  expect(toggleBtn.attributes('aria-pressed')).toBe('true');

  await wrapper.get('textarea').setValue('多行备注');
  await passwordInput.setValue('Pass1234');
  // Submit while checkbox is still false: false must survive submission.
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ bio: '多行备注', secret: 'Pass1234', agreed: false });

  // Toggle checkbox to true via Reka checkbox root button.
  await wrapper.get('[data-slot="checkbox"]').trigger('click');
  await flushPromises();
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ bio: '多行备注', secret: 'Pass1234', agreed: true });
});

test('number control keeps 0 valid, clears to null, blocks invalid drafts without coercion, and resets cleanly', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { count: null as number | null },
    fields: [
      {
        name: 'count',
        label: '数量',
        control: 'number',
        props: { clearable: true },
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;
  const input = wrapper.get('input[id$="-count"]');

  // Invalid text marks form dirty, preserves draft text, and blocks submit with an error.
  await input.setValue('12abc');
  expect(handle.isDirty).toBe(true);
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(wrapper.text()).toContain('请输入有效数字');
  expect((input.element as HTMLInputElement).value).toBe('12abc');
  expect(save).not.toHaveBeenCalled();

  // Reset clears the invalid draft back to empty even though underlying model stayed null.
  expect(await handle.reset()).toEqual({ status: 'completed' });
  await flushPromises();
  expect((input.element as HTMLInputElement).value).toBe('');
  expect(handle.isDirty).toBe(false);

  // Zero is a valid numeric value and must not be coerced to null.
  await input.setValue('0');
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ count: 0 });

  // Partial draft after a valid value must block submit instead of submitting the previous 0.
  await input.setValue('12.');
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(save).toHaveBeenCalledOnce();

  // Clear button sets value to null and clears error.
  await wrapper.get('[data-slot="field-clear"]').trigger('click');
  await flushPromises();
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ count: null });
});

test('number stepper buttons and arrow keys respect step, min, and max bounds', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { qty: 1 as number | null },
    fields: [
      {
        name: 'qty',
        label: '件数',
        control: 'number',
        props: { min: 0, max: 2, step: 0.5 },
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;
  const input = wrapper.get('input[id$="-qty"]');
  const inc = wrapper.get('[data-slot="number-increment"]');
  const dec = wrapper.get('[data-slot="number-decrement"]');

  await inc.trigger('click');
  expect((input.element as HTMLInputElement).value).toBe('1.5');
  await input.trigger('keydown', { key: 'ArrowUp' });
  expect((input.element as HTMLInputElement).value).toBe('2');
  expect(inc.attributes('disabled')).toBeDefined();

  await dec.trigger('click');
  await input.trigger('keydown', { key: 'ArrowDown' });
  expect((input.element as HTMLInputElement).value).toBe('1');
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ qty: 1 });
});

test('numeric select, multi-select, and nullable date preserve exact types and null clears', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      roleId: null as number | null,
      teamIds: [] as number[],
      birthday: null as string | null,
    },
    fields: [
      {
        name: 'roleId',
        label: '角色',
        control: 'select',
        props: {
          options: [
            { label: '管理员', value: 1 },
            { label: '审核员', value: 2 },
          ],
          searchable: false,
        },
      },
      {
        name: 'teamIds',
        label: '团队',
        control: 'multi-select',
        props: {
          options: [
            { label: '平台组', value: 10 },
            { label: '数据组', value: 20 },
          ],
        },
      },
      {
        name: 'birthday',
        label: '出生日期',
        control: 'date',
        props: { nullable: true },
      },
    ],
    protectReset: false,
    submit: save,
  });
  await vi.dynamicImportSettled();
  const handle = wrapper.vm as unknown as FormHandle;

  // String value must be rejected for numeric select; number and null succeed.
  expect(handle.syncField('roleId', '1')).toBe(false);
  expect(handle.syncField('roleId', 2)).toBe(true);
  expect(handle.syncField('teamIds', [10, 20])).toBe(true);
  expect(handle.syncField('birthday', '2026-05-01')).toBe(true);
  await flushPromises();

  expect(wrapper.get('[id$="-roleId"]').text()).toContain('审核员');
  expect(wrapper.get('[id$="-teamIds"]').text()).toContain('平台组');
  expect(wrapper.get('[id$="-birthday"]').text()).toContain('2026-05-01');

  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    roleId: 2,
    teamIds: [10, 20],
    birthday: '2026-05-01',
  });

  // Clearing nullable fields emits null / [].
  wrapper.findComponent({ name: 'SelectRoot' }).vm.$emit('update:modelValue', '__all__');
  expect(handle.syncField('teamIds', [])).toBe(true);
  expect(handle.syncField('birthday', null)).toBe(true);
  await flushPromises();
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({
    roleId: null,
    teamIds: [],
    birthday: null,
  });
});

test('multi-column groups hide empty sections and focus errors in displayed group order', async () => {
  const wrapper = form({
    initialValues: { first: '', second: '', hiddenNote: '' },
    columns: 2,
    groups: [
      { id: 'sec-b', title: '第二组', description: '先显示' },
      { id: 'sec-empty', title: '空分组' },
      { id: 'sec-a', title: '第一组' },
    ],
    fields: [
      {
        name: 'first',
        label: '字段一',
        control: 'input',
        group: 'sec-a',
        rule: z.string().min(1, '字段一必填'),
      },
      {
        name: 'second',
        label: '字段二',
        control: 'input',
        group: 'sec-b',
        colSpan: 'full',
        rule: z.string().min(1, '字段二必填'),
      },
      {
        name: 'hiddenNote',
        label: '隐藏备注',
        control: 'input',
        group: 'sec-empty',
        hidden: true,
      },
    ],
    protectReset: false,
  });
  const handle = wrapper.vm as unknown as FormHandle;

  const groupEls = wrapper.findAll('[data-slot="form-group"]');
  expect(groupEls.map((el) => el.attributes('data-group-id'))).toEqual(['sec-b', 'sec-a']);
  expect(wrapper.text()).not.toContain('空分组');

  // Even though `first` is earlier in `fields`, `second` is displayed first in `sec-b`.
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(document.activeElement).toBe(wrapper.get('input[id$="-second"]').element);
});

test('cross-field rules honor hidden/disabled policy and allow readonly dependencies', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      setPassword: true,
      password: 'Secret123',
      confirmPassword: 'Other123',
      lockedMin: 10 as number | null,
      maxValue: 5 as number | null,
    },
    fields: [
      { name: 'setPassword', label: '设置密码', control: 'switch' },
      {
        name: 'password',
        label: '新密码',
        control: 'password',
        hidden: (v: { setPassword: boolean }) => !v.setPassword,
      },
      { name: 'confirmPassword', label: '确认密码', control: 'password' },
      { name: 'lockedMin', label: '下限', control: 'number', readonly: true },
      { name: 'maxValue', label: '上限', control: 'number' },
    ],
    rules: [
      {
        id: 'password-match',
        dependencies: ['password', 'confirmPassword'],
        target: 'confirmPassword',
        whenDependencyHiddenOrDisabled: 'skip',
        validate: (v: { password: string; confirmPassword: string }) =>
          v.password !== v.confirmPassword ? '两次密码不一致' : null,
      },
      {
        id: 'max-gte-min',
        dependencies: ['lockedMin', 'maxValue'],
        target: 'maxValue',
        whenDependencyHiddenOrDisabled: 'validate',
        validate: (v: { lockedMin: number | null; maxValue: number | null }) =>
          v.lockedMin !== null && v.maxValue !== null && v.maxValue < v.lockedMin
            ? '上限不能小于下限'
            : null,
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;

  // Both cross-field rules fail initially (including readonly dependency `lockedMin`).
  expect(await handle.submit()).toEqual({ status: 'validation-failed' });
  expect(wrapper.text()).toContain('两次密码不一致');
  expect(wrapper.text()).toContain('上限不能小于下限');

  // Fix maxValue so readonly dependency check passes.
  await wrapper.get('input[id$="-maxValue"]').setValue('15');
  await flushPromises();
  expect(wrapper.text()).not.toContain('上限不能小于下限');

  // Hide `password` via switch -> rule with `whenDependencyHiddenOrDisabled: 'skip'` is skipped and error clears.
  await wrapper.get('[id$="-setPassword"]').trigger('click');
  await flushPromises();
  expect(wrapper.text()).not.toContain('两次密码不一致');

  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenCalledOnce();
});

test('cascading clearOnDependencyChange only runs on user changes, supports multi-hop, and guards cycles', async () => {
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: {
      country: 'cn',
      province: 'zj',
      city: 'hz',
      untouchedDep: 'keep',
    },
    fields: [
      { name: 'country', label: '国家', control: 'input' },
      {
        name: 'province',
        label: '省份',
        control: 'input',
        dependencies: ['country'],
        clearOnDependencyChange: true,
      },
      {
        name: 'city',
        label: '城市',
        control: 'input',
        dependencies: ['province'],
        clearOnDependencyChange: ['province'],
      },
      {
        name: 'untouchedDep',
        label: '仅依赖不清值',
        control: 'input',
        dependencies: ['country'],
      },
    ],
    protectReset: false,
    submit: save,
  });
  const handle = wrapper.vm as unknown as FormHandle;

  // Initial load and syncField must NOT clear dependent fields.
  expect((wrapper.get('input[id$="-province"]').element as HTMLInputElement).value).toBe('zj');
  expect((wrapper.get('input[id$="-city"]').element as HTMLInputElement).value).toBe('hz');
  expect(handle.syncField('country', 'us')).toBe(true);
  await flushPromises();
  expect((wrapper.get('input[id$="-province"]').element as HTMLInputElement).value).toBe('zj');
  expect((wrapper.get('input[id$="-city"]').element as HTMLInputElement).value).toBe('hz');

  // User edit on country cascades country -> province -> city while leaving untouchedDep intact.
  await wrapper.get('input[id$="-country"]').setValue('jp');
  await flushPromises();
  expect((wrapper.get('input[id$="-province"]').element as HTMLInputElement).value).toBe('');
  expect((wrapper.get('input[id$="-city"]').element as HTMLInputElement).value).toBe('');
  expect((wrapper.get('input[id$="-untouchedDep"]').element as HTMLInputElement).value).toBe(
    'keep',
  );

  // Reset restores original snapshot without triggering user cascade.
  expect(await handle.reset()).toEqual({ status: 'completed' });
  await flushPromises();
  expect((wrapper.get('input[id$="-country"]').element as HTMLInputElement).value).toBe('cn');
  expect((wrapper.get('input[id$="-province"]').element as HTMLInputElement).value).toBe('zj');
  expect((wrapper.get('input[id$="-city"]').element as HTMLInputElement).value).toBe('hz');
});

test('async optionsSource supports lazy open, retry without clearing value, pagination load more, and resolveSelected', async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const save = vi.fn(async (values: unknown) => values);
  let shouldFail = true;
  let shouldFailSecondPage = true;
  const fetchPage = vi.fn(async ({ pageParam }: { pageParam: number }) => {
    if (pageParam === 2 && shouldFailSecondPage) {
      shouldFailSecondPage = false;
      throw new Error('second page unavailable');
    }
    if (shouldFail) {
      shouldFail = false;
      throw new Error('options network error');
    }
    return pageParam === 1
      ? {
          records: [
            { id: 1, name: '项目一' },
            { id: 2, name: '项目二' },
          ],
          total: 3,
        }
      : { records: [{ id: 3, name: '项目三' }], total: 3 };
  });
  const resolveById = vi.fn(async () => [{ id: 99, name: '历史已选项目' }]);

  const projectSource: SelectOptionsSource<
    number,
    { projectId: number | null },
    { id: number; name: string },
    number,
    SelectOptionsListResult<{ id: number; name: string }>
  > = {
    mode: 'paginated',
    remoteSearch: true,
    searchDebounceMs: 0,
    getOptionValue: (item) => item.id,
    getOptionLabel: (item) => item.name,
    resolveSelected: (ids) => ({
      queryKey: ['test-projects-resolve', ...ids],
      queryFn: resolveById,
    }),
    query: ({ keyword }) => ({
      queryKey: ['test-projects', keyword],
      initialPageParam: 1,
      queryFn: ({ pageParam }) => fetchPage({ pageParam: Number(pageParam) }),
      getNextPageParam: (_last, allPages) => {
        const count = allPages.reduce((sum, p) => sum + p.records.length, 0);
        return count < (allPages[0]?.total ?? 0) ? allPages.length + 1 : undefined;
      },
    }),
  };

  const wrapper = form(
    {
      initialValues: { projectId: 99 as number | null },
      fields: [
        {
          name: 'projectId',
          label: '项目',
          control: 'select',
          props: {
            optionsSource: projectSource,
            searchable: true,
            nullable: true,
          },
        },
      ],
      protectReset: false,
      submit: save,
    },
    queryClient,
  );
  const handle = wrapper.vm as unknown as FormHandle;

  // Before opening: lazy candidate query has not fired, while resolveSelected resolves existing ID label.
  await flushPromises();
  expect(fetchPage).not.toHaveBeenCalled();
  expect(resolveById).toHaveBeenCalledOnce();
  expect(wrapper.get('[data-slot="select-trigger"]').text()).toContain('历史已选项目');

  // Open popup -> first load fails -> error shown, existing value preserved, form still submittable.
  await wrapper.get('[data-slot="select-trigger"]').trigger('click');
  await flushPromises();
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain('options network error');
  expect((await handle.submit()).status).toBe('success');
  expect(save).toHaveBeenLastCalledWith({ projectId: 99 });

  // Retry loads page 1, then clicking Load more appends page 2.
  document.querySelector<HTMLButtonElement>('[data-slot="select-error"] button')?.click();
  await flushPromises();
  expect(document.body.textContent).toContain('项目一');
  expect(document.body.textContent).toContain('项目二');
  const loadMoreBtn = document.querySelector<HTMLButtonElement>('[data-slot="select-load-more"]');
  expect(loadMoreBtn).not.toBeNull();
  loadMoreBtn?.click();
  await flushPromises();
  expect(document.body.textContent).toContain('second page unavailable');
  document.querySelector<HTMLButtonElement>('[data-slot="select-append-error"] button')!.click();
  await flushPromises();
  expect(fetchPage.mock.calls.map(([request]) => request.pageParam)).toEqual([1, 1, 2, 2]);
  expect(document.body.textContent).toContain('项目三');
  expect(document.querySelector('[data-slot="select-load-more"]')).toBeNull();

  queryClient.clear();
});

test('removing an invalid field releases its validation error', async () => {
  const submit = vi.fn();
  const wrapper = form({ initialValues: { name: '', enabled: true }, fields, submit });
  const handle = wrapper.vm as unknown as FormHandle;
  expect((await handle.submit()).status).toBe('validation-failed');
  await wrapper.setProps({ fields: [fields[1]] });
  expect((await handle.submit()).status).toBe('success');
  expect(submit).toHaveBeenCalledOnce();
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
  expect(wrapper.text()).toContain('请等待上传完成');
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
  const locked = shallowRef(false);
  const uploads: { signal: AbortSignal; resolve: (file: UploadedFileItem) => void }[] = [];
  const upload = (_file: File, { signal }: { signal: AbortSignal }) =>
    new Promise<UploadedFileItem>((resolve) => uploads.push({ signal, resolve }));
  const save = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { files: [] },
    fields: [
      {
        name: 'files',
        label: '附件',
        control: 'upload',
        disabled: () => locked.value,
        submitWhenDisabled: true,
        props: { upload },
      },
    ],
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
  // AI modified: disable the included field before completion, then release its buffered uploads.
  locked.value = true;
  await flushPromises();
  expect((await handle.submit()).status).toBe('validation-failed');
  const firstFile = { id: '1', name: 'first.txt' };
  const secondFile = { id: '2', name: 'second.txt' };
  uploads[0]!.resolve(firstFile);
  uploads[1]!.resolve(secondFile);
  await flushPromises();
  expect((await handle.submit()).status).toBe('validation-failed');
  expect(save).not.toHaveBeenCalled();
  locked.value = false;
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

// AI modified: the shortcut shares the save guard and never submits a table filter.
test('keyboard save is opt-in, scoped, and ignores repeat and blocked events', async () => {
  const submit = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { title: 'A' },
    fields: [{ name: 'title', label: '标题', control: 'input' }],
    submit,
  });
  const input = wrapper.get('input');
  await input.trigger('keydown', { key: 's', ctrlKey: true });
  expect(submit).not.toHaveBeenCalled();
  await wrapper.setProps({ saveShortcut: true });
  await input.trigger('keydown', { key: 's', metaKey: true });
  await flushPromises();
  expect(submit).toHaveBeenCalledTimes(1);
  await input.trigger('keydown', { key: 's', ctrlKey: true, repeat: true });
  await wrapper.setProps({ blocked: true });
  await input.trigger('keydown', { key: 's', ctrlKey: true });
  await flushPromises();
  expect(submit).toHaveBeenCalledTimes(1);
  await wrapper.setProps({ blocked: false });
  await input.trigger('keydown', { key: 's', ctrlKey: true });
  await flushPromises();
  expect(submit).toHaveBeenCalledTimes(2);
});

test('image upload retains failed drafts, reports progress and retries before saving', async () => {
  let finishUpload!: (image: { id: string; name: string; url: string }) => void;
  const uploaded = new Promise((resolve) => {
    finishUpload = resolve;
  });
  const upload = vi
    .fn()
    .mockRejectedValueOnce(new Error('连接失败'))
    .mockImplementationOnce((_file: File, options: { onProgress: (progress: number) => void }) => {
      options.onProgress(42);
      return uploaded;
    });
  const submit = vi.fn(async (values: unknown) => values);
  const wrapper = form({
    initialValues: { images: [] },
    fields: [
      {
        name: 'images',
        label: '封面',
        control: 'upload',
        props: { listType: 'picture', maxCount: 1, accept: 'image/*', upload },
      },
    ],
    submit,
  });
  await vi.dynamicImportSettled();
  const input = wrapper.get('input[type="file"]');
  Object.defineProperty(input.element, 'files', {
    value: [new File(['test'], 'cover.png', { type: 'image/png' })],
    configurable: true,
  });
  await input.trigger('change');
  await flushPromises();
  expect(wrapper.text()).toContain('连接失败');
  const handle = wrapper.vm as unknown as FormHandle;
  expect((await handle.submit()).status).toBe('validation-failed');
  expect(submit).not.toHaveBeenCalled();
  await wrapper.get('[aria-label="重试"]').trigger('click');
  const progress = wrapper.get('[role="progressbar"]');
  expect(progress.attributes()).toMatchObject({
    'aria-label': 'cover.png',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuenow': '42',
  });
  expect(progress.get('[data-slot="progress-indicator"]').attributes('style')).toContain(
    'translateX(-58%)',
  );
  const image = { id: 'cover', name: 'cover.png', url: '/cover.png' };
  finishUpload(image);
  await flushPromises();
  expect(wrapper.get('img').attributes('src')).toBe('/cover.png');
  expect(await handle.submit()).toEqual({ status: 'success', saved: { images: [image] } });
});

test('compact upload blocks duplicate picks and reports bounded progress', async () => {
  const wrapper = mount(FileUploadTrigger, {
    props: { compact: true, label: '选择图片', loading: true, progress: 103 },
  });
  wrappers.push(wrapper);
  const button = wrapper.get<HTMLButtonElement>('[data-slot="file-upload-compact"]');
  expect(button.element.disabled).toBe(true);
  expect(button.find('[role="progressbar"]').exists()).toBe(false);
  expect(wrapper.get('[role="progressbar"]').attributes()).toMatchObject({
    'aria-label': '选择图片',
    'aria-valuenow': '100',
  });
  await wrapper.setProps({ progress: -1 });
  expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0');
  const pick = vi
    .spyOn(wrapper.get<HTMLInputElement>('input').element, 'click')
    .mockImplementation(() => {});
  await button.trigger('click');
  expect(pick).not.toHaveBeenCalled();
  await wrapper.setProps({ loading: false });
  expect(wrapper.find('[role="progressbar"]').exists()).toBe(false);
  await button.trigger('click');
  expect(pick).toHaveBeenCalledTimes(1);
});
