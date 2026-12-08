import { accessSessionServer, type DemoPassword, type MockSessionState } from './mock-store';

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

// AI modified: persist only a verifier for each temporary password issued by the demo directory.
export async function issueDemoPassword() {
  const temporaryPassword = 'Tmp' + crypto.randomUUID().replaceAll('-', '').slice(0, 16) + '9A';
  const expiresAt = Date.now() + 86400000;
  return {
    temporaryPassword,
    tempPasswordExpiresAt: new Date(expiresAt).toISOString(),
    verifier: { ...(await createDemoPassword(temporaryPassword)), expiresAt },
  };
}

function savedPassword(state: MockSessionState, username: string) {
  return state.passwords && Object.hasOwn(state.passwords, username)
    ? state.passwords[username]
    : undefined;
}

export async function prepareDemoPasswordCheck(username: string, password: string) {
  const saved = await accessSessionServer((state) => savedPassword(state, username));
  const matches = saved
    ? (await createDemoPassword(password, saved.salt)).digest === saved.digest
    : (username === 'admin' && password === '123456') ||
      (['other-user', 'lin.wei'].includes(username) && password === 'demo-only');
  // AI modified: reject a password reset or expiry that occurred while deriving the digest.
  return (state: MockSessionState) => {
    const current = savedPassword(state, username);
    return (
      matches && current?.digest === saved?.digest && (current?.expiresAt ?? Infinity) > Date.now()
    );
  };
}
