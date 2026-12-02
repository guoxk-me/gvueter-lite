import { accessSessionServer, type DemoPassword } from './mock-store';

// AI modified: the simulated server can verify a changed demo password without persisting its plaintext.
export async function createDemoPassword(
  password: string,
  salt: string = crypto.randomUUID(),
): Promise<DemoPassword> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 200_000 },
    key,
    256,
  );
  return {
    salt,
    digest: Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join(''),
  };
}

export async function checkDemoPassword(username: string, password: string) {
  if (!['admin', 'other-user', 'lin.wei'].includes(username)) return false;
  const saved = await accessSessionServer((state) => state.passwords?.[username]);
  if (!saved) return password === (username === 'admin' ? '123456' : 'demo-only');
  return (await createDemoPassword(password, saved.salt)).digest === saved.digest;
}
