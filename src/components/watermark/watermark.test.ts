import { flushPromises, mount } from '@vue/test-utils';
import { expect, test, vi } from 'vite-plus/test';
import AppWatermark from './AppWatermark.vue';
test('the watermark draws the supplied lines, repairs accidental removal and disappears when disabled', async () => {
  const fillText = vi.fn();
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillText,
  } as unknown as CanvasRenderingContext2D);
  const url = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,AA==');
  const wrapper = mount(AppWatermark, {
    props: { enabled: true, lines: ['Demo (demo)', 'Internal'] },
  });
  const tile = document.querySelector<HTMLElement>('[data-slot="app-watermark"]')!;
  try {
    expect(fillText.mock.calls.map((call) => call[0])).toEqual(['Demo (demo)', 'Internal']);
    tile.remove();
    await vi.waitFor(() => expect(tile.isConnected).toBe(true));
    tile.style.display = 'none';
    await vi.waitFor(() => expect(tile.style.display).toBe(''));
    await wrapper.setProps({ enabled: false });
    await flushPromises();
    expect(tile.isConnected).toBe(false);
  } finally {
    wrapper.unmount();
    context.mockRestore();
    url.mockRestore();
  }
});
