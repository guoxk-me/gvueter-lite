import { flushPromises, mount } from '@vue/test-utils';
import { expect, test, vi } from 'vite-plus/test';
import WorkspaceStatus from './WorkspaceStatus.vue';

test('withdraws the update prompt after rollback and honors dismissal for a seen release', async () => {
  vi.stubEnv('VITE_CHECK_UPDATES', 'true');
  let deployedVersion = 'new-release';
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ version: deployedVersion })),
  );
  const confirmRefresh = vi.fn<(_isCurrentRelease: () => boolean) => Promise<void>>();
  const wrapper = mount(WorkspaceStatus, { props: { active: true, confirmRefresh } });
  async function publish(version: string) {
    deployedVersion = version;
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
  }
  try {
    await flushPromises();
    expect(wrapper.find('[role="status"]').exists()).toBe(true);
    await wrapper.get('button').trigger('click');
    const canReload = confirmRefresh.mock.calls[0]![0];
    expect(canReload()).toBe(true);
    await publish(__APP_BUILD_ID__);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    expect(canReload()).toBe(false);

    await publish('second-release');
    await wrapper.get('button[data-variant="ghost"]').trigger('click');
    await publish('second-release');
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    await publish('third-release');
    expect(wrapper.find('[role="status"]').exists()).toBe(true);
    await publish('second-release');
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  } finally {
    wrapper.unmount();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
