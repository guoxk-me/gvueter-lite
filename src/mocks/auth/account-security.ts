import { http, HttpResponse } from 'msw/http';
import { accessSessionServer, type MockSessionState } from './mock-store';
import { prepareDemoPasswordCheck, createDemoPassword } from './demo-password';
import { demoDirectoryUser, finishDemoPasswordChange, revokeDemoSessions } from '../identity/state';
import { readMockSettings } from '../identity/settings';
import { recordDemoPasswordAttempt, recordDemoRecovery } from '../identity/login-security';

const fail = (status: number, code: string, message: string) =>
  HttpResponse.json({ code, message }, { status });
const ok = (data: unknown) => HttpResponse.json({ data });
function authorized(state: MockSessionState, request: Request) {
  const session = state.session;
  return session &&
    session.expiresAt > Date.now() &&
    !session.mustChangePassword &&
    session.authContext === request.headers.get('X-Auth-Context')
    ? session
    : null;
}
const unauthorized = () => fail(401, 'UNAUTHORIZED', '请重新登录');
const invalidOtp = () => fail(400, 'INVALID_TOTP', '验证码错误或已使用');
const invalidRecovery = () => fail(400, 'INVALID_RECOVERY_CODE', '账号或恢复码无效');
const locked = () => fail(429, 'LOGIN_RETRY_LATER', '尝试次数过多，请稍后重试');
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
async function recoveryHash(code: string) {
  return hex(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.toLowerCase())),
    ),
  );
}
// AI modified: prepare Web Crypto work outside IndexedDB, then consume the matched counter inside its write transaction.
export async function demoAuthenticatorStep(secret?: string, code?: string) {
  if (!secret || !/^[A-Z2-7]{32}$/.test(secret) || !code || !/^\d{6}$/.test(code)) return -1;
  const bits = Array.from(secret, (n) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(n).toString(2).padStart(5, '0'),
  ).join('');
  const bytes = Uint8Array.from({ length: 20 }, (_, i) =>
    Number.parseInt(bits.slice(i * 8, i * 8 + 8), 2),
  );
  const key = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-1' }, false, [
    'sign',
  ]);
  const step = Math.floor(Date.now() / 30_000);
  for (const counter of [step, step - 1, step + 1]) {
    const message = new DataView(new ArrayBuffer(8));
    message.setBigUint64(0, BigInt(counter));
    const mac = new DataView(await crypto.subtle.sign('HMAC', key, message));
    const offset = mac.getUint8(19) & 15;
    if (((mac.getUint32(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0') === code)
      return counter;
  }
  return -1;
}
async function change(request: Request, isRecovery: boolean) {
  const body = (await request.json()) as {
    password?: string;
    action?: string;
    secret?: string;
    otpCode?: string;
  };
  const snapshot = await accessSessionServer((state) => {
    const session = authorized(state, request);
    if (!session) return null;
    return { user: session.user, secret: state.factors?.[session.user.id]?.secret };
  });
  if (!snapshot) return unauthorized();
  const kind = isRecovery ? 'recovery' : body.action;
  if (kind !== 'recovery' && kind !== 'enable' && kind !== 'disable')
    return fail(400, 'VALIDATION_FAILED', '无效的操作');
  const passwordMatches = await prepareDemoPasswordCheck(
    snapshot.user.username,
    body.password ?? '',
  );
  const step = await demoAuthenticatorStep(
    kind === 'enable' ? body.secret : snapshot.secret,
    body.otpCode,
  );
  const code = kind === 'disable' ? undefined : hex(crypto.getRandomValues(new Uint8Array(24)));
  const digest = code ? await recoveryHash(code) : undefined;
  return accessSessionServer((state) => {
    const user = authorized(state, request)?.user;
    if (!user || user.id !== snapshot.user.id) return unauthorized();
    state.factors ??= {};
    const factor = state.factors[user.id] ?? { lastStep: -1 };
    const validPassword = passwordMatches(state);
    if (factor.secret !== snapshot.secret || (kind === 'enable' && factor.secret))
      return fail(409, 'VALIDATION_FAILED', '认证器设置已变化');
    const needsOtp = !!factor.secret || kind === 'enable';
    const validOtp = !needsOtp || step > factor.lastStep;
    const attempt = recordDemoPasswordAttempt(
      state,
      user.id,
      user.username,
      'auth.security_verification',
      validPassword && validOtp,
      readMockSettings().security.maxLoginFailures,
    );
    if (attempt === 'locked') return locked();
    if (!validPassword) return fail(400, 'INVALID_CURRENT_PASSWORD', '当前密码不正确');
    if (!validOtp) return invalidOtp();
    if (kind === 'enable') factor.secret = body.secret;
    if (kind === 'disable') delete factor.secret;
    factor.lastStep = factor.secret ? step : -1;
    if (digest) factor.recoveryHash = digest;
    state.factors[user.id] = factor;
    // AI modified: commit factor changes and the revocation of other devices together.
    revokeDemoSessions(state, (device) => device.userId === user.id && !device.current);
    return ok({
      enabled: !!factor.secret,
      hasRecoveryCode: !!factor.recoveryHash,
      recoveryCode: code,
    });
  });
}
export const accountSecurityHandlers = [
  http.get('/api/auth/factors', ({ request }) =>
    accessSessionServer((state) => {
      const session = authorized(state, request);
      if (!session) return unauthorized();
      const factor = state.factors?.[session.user.id];
      return ok({
        enabled: !!factor?.secret,
        hasRecoveryCode: !!factor?.recoveryHash,
        canEnroll: true,
      });
    }),
  ),
  http.post('/api/auth/authenticator', ({ request }) => change(request, false)),
  http.post('/api/auth/recovery-code', ({ request }) => change(request, true)),
  http.post('/api/auth/recover', async ({ request }) => {
    // AI modified: public recovery attempts share one minute-long window across the demo browser's tabs.
    const allowed = await accessSessionServer((state) => {
      const now = Date.now();
      state.recoveryAttempts = (state.recoveryAttempts ?? []).filter((time) => time > now - 60_000);
      if (state.recoveryAttempts.length >= 20) return false;
      state.recoveryAttempts.push(now);
      return true;
    });
    if (!allowed) return fail(429, 'RATE_LIMITED', '请求过于频繁，请稍后重试');
    const { username, recoveryCode, newPassword } = (await request.json()) as Record<
      string,
      string
    >;
    if (!username || !recoveryCode || !/^[a-f0-9]{48}$/i.test(recoveryCode))
      return invalidRecovery();
    const digest = await recoveryHash(recoveryCode);
    const options = readMockSettings().security;
    if (
      !newPassword ||
      Array.from(newPassword).length < options.passwordMinLength ||
      Array.from(newPassword).length > 64 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      [
        'password1',
        'password123',
        'qwerty123',
        'abc12345',
        'admin123',
        'admin1234',
        'welcome1',
        'letmein1',
        'iloveyou1',
      ].includes(newPassword.toLowerCase())
    )
      return fail(400, 'WEAK_PASSWORD', '请选择更安全的密码');
    const samePassword = await prepareDemoPasswordCheck(username, newPassword);
    const replacement = await createDemoPassword(newPassword);
    return accessSessionServer((state) => {
      const user = demoDirectoryUser(username, state.directory);
      const id = user?.enabled ? user.id : username === 'other-user' ? username : undefined;
      if (!id || !state.factors?.[id]?.recoveryHash || state.factors[id].recoveryHash !== digest)
        return invalidRecovery();
      if (samePassword(state)) return fail(400, 'PASSWORD_UNCHANGED', '新密码不能与原密码相同');
      state.passwords = { ...state.passwords, [username]: replacement };
      finishDemoPasswordChange(state, username);
      delete state.factors[id];
      recordDemoRecovery(state, id, username);
      revokeDemoSessions(state, (device) => device.userId === id);
      return ok({ recovered: true });
    });
  }),
];
