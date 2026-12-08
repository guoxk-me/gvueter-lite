import { flushPromises, mount } from '@vue/test-utils';
import { expect, test, vi } from 'vite-plus/test';
import * as dictionaries from '@/api/dicts';
import DictSortEditor from './DictSortEditor.vue';

test('a failed inline reorder retains the draft and retry writes only the sort field', async () => {
  const entry: dictionaries.DictItem = {
    id: 'urgent',
    dictTypeId: 'priority',
    label: '紧急',
    value: 'urgent',
    sortOrder: 5,
    color: 'warning',
    enabled: true,
    description: '',
    createdAt: '',
    updatedAt: '',
  };
  const update = vi
    .spyOn(dictionaries, 'updateDictItem')
    .mockRejectedValueOnce(new Error('保存失败'))
    .mockResolvedValueOnce({ ...entry, sortOrder: 11 });
  const editor = mount(DictSortEditor, { props: { entry } });
  try {
    await editor.get('button').trigger('click');
    await editor.get('input').setValue('11');
    await editor.get('form').trigger('submit');
    await flushPromises();
    expect(editor.get('[role="alert"]').text()).toBe('保存失败');
    expect(editor.get('input').element.value).toBe('11');
    await editor.get('form').trigger('submit');
    await flushPromises();
    expect(update).toHaveBeenLastCalledWith('priority', 'urgent', { sortOrder: 11 });
    expect(editor.emitted('saved')).toHaveLength(1);
    expect(editor.find('input').exists()).toBe(false);
  } finally {
    editor.unmount();
    update.mockRestore();
  }
});
