import { mount } from '@vue/test-utils';
import { expect, it } from 'vite-plus/test';
import { h } from 'vue';
import ChartContainer from './ChartContainer.vue';
import ChartLegendContent from './ChartLegendContent.vue';
it('keeps a named figure and a readable legend including zero-count categories', () => {
  const chart = mount(ChartContainer, {
    props: { title: '渠道分布' },
    slots: {
      default: () =>
        h(ChartLegendContent, {
          entries: [{ label: 'Direct', count: 0, color: 'var(--chart-1)' }],
        }),
    },
  });
  expect(chart.get('figcaption').text()).toBe('渠道分布');
  expect(chart.get('li').text()).toContain('Direct · 0');
});
