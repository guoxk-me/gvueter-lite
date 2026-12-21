import { writeFingerprint } from '@/query/confirmed-write';
// AI modified: PostgreSQL JSONB may reorder keys. Array order and exact field contents still matter.
export function approvalKey(name: string, args: unknown) {
  return writeFingerprint(
    JSON.stringify([name, args], (_key, field: unknown) => {
      if (!field || typeof field !== 'object' || Array.isArray(field)) return field;
      return Object.fromEntries(
        Object.entries(field).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
      );
    }),
  );
}
export async function operationIdFor(runId: string, callId: string) {
  const hash = await writeFingerprint(runId + ':' + callId);
  const variant = ((Number.parseInt(hash[16]!, 16) & 3) | 8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    '4' + hash.slice(13, 16),
    variant + hash.slice(17, 20),
    hash.slice(20, 32),
  ].join('-');
}
