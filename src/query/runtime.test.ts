import { expect, test, vi } from 'vite-plus/test';
import { QueryObserver } from '@tanstack/vue-query';
import { shallowRef } from 'vue';
import { createQueryRuntime, type QueryIdentity } from './runtime';
import { confirmWrite, writeFingerprint } from './confirmed-write';
import { ApiError } from '@/http/api-error';

test('a retry after session recovery and reload reuses the original write receipt', async () => {
  const account = { accountId: 'a', context: 'a1' };
  const identity = shallowRef<QueryIdentity | null>(account);
  const hasLeftSession = shallowRef(false);
  const options = { identity, hasLeftSession, storage: sessionStorage, notify: vi.fn() };
  sessionStorage.clear();
  const first = createQueryRuntime(options);
  const write = vi
    .fn<(id: string, context: string) => Promise<void>>()
    .mockRejectedValue(new Error('lost response'));
  const verify = vi.fn().mockResolvedValue(false);
  const fingerprint = async () => 'same-content';
  await expect(
    confirmWrite(first, 'upload-file', fingerprint, write, verify),
  ).rejects.toMatchObject({ code: 'WRITE_RECEIPT_PENDING' });
  const original = write.mock.calls[0]!;
  identity.value = null;
  identity.value = account;
  expect(first.operations.pending.value[0]?.operationId).toBe(original[0]);
  first.dispose();
  const resumed = createQueryRuntime(options);
  verify.mockResolvedValue(true);
  await confirmWrite(resumed, 'upload-file', fingerprint, write, verify);
  expect(write.mock.calls).toEqual([original, original]);
  expect(verify).toHaveBeenLastCalledWith(original[0], 'a1');
  expect(resumed.operations.pending.value).toHaveLength(0);
  resumed.dispose();
});

test('HTTP file and announcement writes keep identical fingerprints and valid operation IDs', async () => {
  const document = new Blob([new Uint8Array([0, 128, 255])]);
  const announcement = '公告 📣';
  const expectedFile = await writeFingerprint(document);
  const expectedAnnouncement = await writeFingerprint(announcement);
  const nativeCrypto = crypto;
  const account = { accountId: 'a', context: 'a1' };
  const runtime = createQueryRuntime({ identity: shallowRef(account), notify: vi.fn() });
  const write = vi.fn<(id: string, context: string) => Promise<void>>().mockResolvedValue();
  try {
    vi.stubGlobal('crypto', { getRandomValues: nativeCrypto.getRandomValues.bind(nativeCrypto) });
    expect(await writeFingerprint(document)).toBe(expectedFile);
    expect(await writeFingerprint(announcement)).toBe(expectedAnnouncement);
    await confirmWrite(runtime, 'upload-file', () => writeFingerprint(document), write, vi.fn());
    await confirmWrite(
      runtime,
      'publish-announcement',
      () => writeFingerprint(announcement),
      write,
      vi.fn(),
    );
    const ids = write.mock.calls.map(([id]) => id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids)
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  } finally {
    vi.unstubAllGlobals();
    runtime.dispose();
  }
});

test('two observers share one terminal error and exactly one retry', async () => {
  const notify = vi.fn();
  const runtime = createQueryRuntime({
    identity: shallowRef<QueryIdentity | null>({ accountId: 'a', context: 'a1' }),
    notify,
  });
  runtime.client.setDefaultOptions({
    queries: { ...runtime.client.getDefaultOptions().queries, retryDelay: 0 },
  });
  const read = vi
    .fn()
    .mockRejectedValue(new ApiError({ message: '读取失败', kind: 'http', status: 503 }));
  const first = new QueryObserver(runtime.client, { queryKey: ['a1', 'records'], queryFn: read });
  const second = new QueryObserver(runtime.client, { queryKey: ['a1', 'records'], queryFn: read });
  const unsubscribe1 = first.subscribe(() => undefined),
    unsubscribe2 = second.subscribe(() => undefined);
  await vi.waitFor(() => expect(first.getCurrentResult().isError).toBe(true));
  expect(read).toHaveBeenCalledTimes(2);
  expect(notify).toHaveBeenCalledExactlyOnceWith('读取失败');
  unsubscribe1();
  unsubscribe2();
  runtime.dispose();
});
test('old identity and inactive observers never notify the new page', async () => {
  const identity = shallowRef<QueryIdentity | null>({ accountId: 'a', context: 'a1' });
  const notify = vi.fn();
  const runtime = createQueryRuntime({ identity, notify });
  await expect(
    runtime.client.fetchQuery({
      queryKey: ['a1', 'detail'],
      queryFn: () => Promise.reject(new ApiError({ message: 'bad', kind: 'http', status: 403 })),
    }),
  ).rejects.toThrow('bad');
  expect(notify).not.toHaveBeenCalled();
  identity.value = { accountId: 'b', context: 'b1' };
  expect(runtime.client.getQueryCache().getAll()).toHaveLength(0);
  runtime.dispose();
});
