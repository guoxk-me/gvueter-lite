import { flushPromises, mount } from '@vue/test-utils';
import { expect, test, vi } from 'vite-plus/test';
import { routerKey } from 'vue-router';
import AiMarkdown from './AiMarkdown.vue';

test('opens external links in a new tab while keeping internal links in-app and blocking raw HTML/images', () => {
  const wrapper = mount(AiMarkdown, {
    props: {
      text: [
        '[DeepSeek](https://api.deepseek.com)',
        '[用户列表](/system/users)',
        '![pixel](https://tracker.example/p.png)',
        '<script>alert(1)</script>',
      ].join('\n\n'),
    },
  });

  const links = wrapper.findAll('a');
  expect(links[0]?.attributes('href')).toBe('https://api.deepseek.com');
  expect(links[0]?.attributes('target')).toBe('_blank');
  expect(links[0]?.attributes('rel')).toBe('noopener noreferrer');

  expect(links[1]?.attributes('href')).toBe('/system/users');
  expect(links[1]?.attributes('target')).toBeUndefined();

  // Disabled image syntax must never render an <img> tag; its fallback link also opens safely.
  expect(wrapper.find('img').exists()).toBe(false);
  expect(links[2]?.attributes('target')).toBe('_blank');
  expect(links[2]?.attributes('rel')).toBe('noopener noreferrer');
  expect(wrapper.find('script').exists()).toBe(false);
});

test('copies literal code only after streaming, escapes fence labels and scrolls wide tables locally', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const code = '<script>unsafe()</script> & 1 < 2';
  const wrapper = mount(AiMarkdown, {
    props: {
      text: ['```<img>', code, '```', '', '|a|b|', '|-|-|', '|1|2|'].join('\n'),
      streaming: true,
    },
  });
  try {
    expect(wrapper.find('img, script, [data-copy-code]').exists()).toBe(false);
    expect(wrapper.findAll('.ai-table-wrap table td').map((cell) => cell.text())).toEqual([
      '1',
      '2',
    ]);
    await wrapper.setProps({ streaming: false });
    await flushPromises();
    expect(wrapper.get('.ai-code-header').text()).toContain('<img>');
    await wrapper.get('[data-copy-code]').trigger('click');
    expect(writeText).toHaveBeenCalledWith(code + '\n');
    await flushPromises();
    expect(wrapper.get('[data-copy-code]').text()).toContain('已复制');
    await wrapper.setProps({ text: 'no code' });
    expect(wrapper.find('[data-copy-code]').exists()).toBe(false);
  } finally {
    wrapper.unmount();
    vi.unstubAllGlobals();
  }
});

test('navigates safe internal markdown links via vue-router instead of full page reload', async () => {
  const push = vi.fn().mockResolvedValue(undefined);
  const wrapper = mount(AiMarkdown, {
    props: {
      text: '[编辑用户](/system/users/123/edit) · [外链](https://example.com)',
    },
    global: {
      provide: {
        [routerKey as symbol]: { push },
      },
    },
  });
  const [internal, external] = wrapper.findAll('a');
  await internal!.trigger('click', { button: 0 });
  expect(push).toHaveBeenCalledWith('/system/users/123/edit');
  await external!.trigger('click', { button: 0 });
  expect(push).toHaveBeenCalledTimes(1);
});
