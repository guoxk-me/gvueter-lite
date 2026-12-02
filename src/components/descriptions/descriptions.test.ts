import { mount } from '@vue/test-utils';
import { expect, test, vi } from 'vite-plus/test';
import { DescriptionItem, Descriptions } from './index';

test('detail pairs preserve zero, show a placeholder for a missing value and copy only the field value', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  try {
    const wrapper = mount(Descriptions, {
      props: { bordered: true, columns: 3 },
      slots: {
        default:
          '<DescriptionItem label="Count" :value="0" copyable/><DescriptionItem label="Note"/>',
      },
      global: { components: { DescriptionItem } },
    });
    expect(wrapper.findAll('dt').map((field) => field.text())).toEqual(['Count', 'Note']);
    expect(wrapper.findAll('dd').map((field) => field.text())).toEqual(['0', '—']);
    expect(wrapper.get('button').attributes('type')).toBe('button');
    await wrapper.get('button').trigger('click');
    expect(writeText).toHaveBeenCalledWith('0');
    wrapper.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});
