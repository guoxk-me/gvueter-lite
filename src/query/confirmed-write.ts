import { ApiError } from '@/http';
import { t } from '@/locales';
import { isDefiniteRejection } from './error-policy';
import type { QueryRuntime } from './runtime';

export async function writeFingerprint(content: string | Blob): Promise<string> {
  const bytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : await content.arrayBuffer();
  // AI modified: HTTP deployments need the same SHA-256 receipt keys as secure contexts.
  if (!crypto.subtle) {
    const { sha256 } = await import('js-sha256');
    return sha256(bytes);
  }
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function newWriteOperationId(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  // AI modified: getRandomValues also supplies secure random bytes on plain HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

// AI modified: repeated explicit submissions recover the same receipt across a lost response or page reload.
export async function confirmWrite(
  runtime: QueryRuntime,
  resource: 'publish-announcement' | 'upload-file',
  fingerprint: () => Promise<string>,
  write: (operationId: string, context: string) => Promise<unknown>,
  verify: (operationId: string, context: string) => Promise<boolean>,
) {
  const generation = runtime.generation.value;
  const identity = runtime.identity.value;
  const target = await fingerprint();
  if (!identity || generation !== runtime.generation.value)
    throw new ApiError({ kind: 'not-executed', message: t('query.identityInvalidated') });
  const prior = runtime.operations.pending.value.find(
    (op) => op.accountId === identity.accountId && op.resource === resource && op.target === target,
  );
  if (prior?.status === 'pending')
    throw new ApiError({ kind: 'not-executed', message: t('query.pendingConflict') });
  const operationId = prior?.operationId ?? newWriteOperationId();
  if (prior) runtime.operations.update(operationId, { status: 'pending' });
  else if (
    !runtime.operations.add({
      operationId,
      resource,
      target,
      accountId: identity.accountId,
      action: 'create',
      status: 'pending',
      verificationAttempted: false,
    })
  ) {
    throw new ApiError({ kind: 'not-executed', message: t('query.registerFailed') });
  }
  try {
    await write(operationId, identity.context);
  } catch (error) {
    if (generation !== runtime.generation.value) throw error;
    if (isDefiniteRejection(error)) {
      // A permission denial on a retry says nothing about an earlier attempt.
      if (!prior || (error instanceof ApiError && error.code === 'OPERATION_RESOURCE_REMOVED'))
        runtime.operations.remove(operationId);
      else runtime.operations.update(operationId, { status: 'unknown' });
      throw error;
    }
    const confirmed = await verify(operationId, identity.context).catch(() => false);
    if (generation !== runtime.generation.value) throw error;
    if (!confirmed) {
      runtime.operations.update(operationId, { status: 'unknown', verificationAttempted: true });
      throw new ApiError({
        kind: 'unknown',
        code: 'WRITE_RECEIPT_PENDING',
        message: t('query.retryWithReceipt'),
        cause: error,
      });
    }
  }
  if (generation !== runtime.generation.value)
    throw new ApiError({ kind: 'not-executed', message: t('query.identityInvalidated') });
  runtime.operations.remove(operationId);
}
