// AI modified: explicit imports expose dependencies to type and boundary checks.
import { readonly, shallowRef } from 'vue';
import { z } from 'zod';
import { t } from '@/locales';

export const operationStorageKey = 'gvueter:pending-writes:v1';
const operationSchema = z
  .object({
    operationId: z.string().uuid(),
    accountId: z.string().min(1).max(200),
    resource: z.string().min(1).max(100),
    action: z.string().min(1).max(100),
    target: z.string().min(1).max(200),
    status: z.enum(['pending', 'unknown']),
    // AI modified: keep only row identifiers for interrupted batches, never row payloads.
    batchIds: z
      .array(z.union([z.string(), z.number()]))
      .readonly()
      .optional(),
    verificationAttempted: z.boolean(),
  })
  .strict();
const storedSchema = z
  .object({ version: z.literal(1), operations: z.array(operationSchema).max(100) })
  .strict();
export type PendingOperation = z.infer<typeof operationSchema>;
export type OperationScope = Pick<PendingOperation, 'resource' | 'action' | 'target'>;

export function createOperationRegistry(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined,
  notify: (message: string) => void,
) {
  const pending = shallowRef<PendingOperation[]>([]);
  let warned = false;
  function storageFailed() {
    if (!warned) notify(t('query.storageUnavailable'));
    warned = true;
  }
  function persist() {
    try {
      if (!storage) {
        storageFailed();
        return;
      }
      // AI modified: reconstruct a whitelist; request payloads never enter recovery storage.
      storage.setItem(
        operationStorageKey,
        JSON.stringify({
          version: 1,
          operations: pending.value.map((op) => ({
            operationId: op.operationId,
            accountId: op.accountId,
            resource: op.resource,
            action: op.action,
            target: op.target,
            status: op.status,
            batchIds: op.batchIds,
            verificationAttempted: op.verificationAttempted,
          })),
        }),
      );
    } catch {
      storageFailed();
    }
  }
  function restore(accountId: string) {
    // AI modified: a failed storage write must not erase newer in-memory recovery markers.
    if (pending.value.length) {
      pending.value = pending.value
        .filter((op) => op.accountId === accountId)
        .map((op) => ({ ...op, status: 'unknown' }));
      persist();
      return;
    }
    let raw: string | null | undefined;
    try {
      raw = storage?.getItem(operationStorageKey);
    } catch {
      storageFailed();
      return;
    }
    if (!raw) return;
    // AI modified: corrupt JSON and unavailable storage need different recovery feedback.
    try {
      const saved = storedSchema.safeParse(JSON.parse(raw));
      if (!saved.success) {
        notify(t('query.markerCorrupt'));
        return;
      }
      pending.value = saved.data.operations
        .filter((op) => op.accountId === accountId)
        .map((op) => ({ ...op, status: 'unknown' }));
      persist();
    } catch {
      notify(t('query.markerCorrupt'));
    }
  }
  function add(operation: PendingOperation) {
    if (pending.value.length >= 100 || !operationSchema.safeParse(operation).success) {
      notify(t('query.registerFailed'));
      return false;
    }
    if (
      pending.value.some(
        (op) =>
          op.accountId === operation.accountId &&
          op.resource === operation.resource &&
          op.target === operation.target,
      )
    )
      return false;
    pending.value = [...pending.value, operation];
    persist();
    return true;
  }
  function update(
    operationId: string,
    patch: Partial<Pick<PendingOperation, 'status' | 'verificationAttempted' | 'batchIds'>>,
  ) {
    pending.value = pending.value.map((op) =>
      op.operationId === operationId ? { ...op, ...patch } : op,
    );
    persist();
  }
  function remove(operationId: string) {
    pending.value = pending.value.filter((op) => op.operationId !== operationId);
    persist();
  }
  function clear() {
    pending.value = [];
    persist();
  }
  return { pending: readonly(pending), restore, add, update, remove, clear };
}
