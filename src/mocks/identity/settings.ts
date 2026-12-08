import { http, HttpResponse } from 'msw/http';
import {
  settingsChangesSchema,
  settingsSchema,
  type SystemSettings,
} from '@/api/settings/contracts';
import { accessSessionServer } from '../auth/mock-store';
import brandDefaults from '@/config/brand-defaults.json';
const defaults: SystemSettings = {
  site: {
    siteName: brandDefaults.name,
    siteEdition: brandDefaults.edition,
    siteDescription: '',
    logoUrl: '',
    footerText: '',
    watermarkEnabled: false,
    watermarkText: '',
  },
  security: {
    sessionIdleTimeoutMinutes: 480,
    rememberMeDays: 30,
    passwordMinLength: 8,
    maxLoginFailures: 5,
  },
  upload: {
    maxFileSizeMb: 10,
    allowedMimeTypes: [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain',
      'text/csv',
      'application/json',
      'application/zip',
      ...['wordprocessingml.document', 'spreadsheetml.sheet', 'presentationml.presentation'].map(
        (type) => 'application/vnd.openxmlformats-officedocument.' + type,
      ),
    ],
  },
};
const storageKey = 'gvueter-demo-system-settings';
export function readMockSettings() {
  try {
    const settings = settingsSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? 'null'));
    return { ...settings, site: { ...defaults.site, ...settings.site } };
  } catch {
    return defaults;
  }
}
export async function checkMockSession(request: Request, subject?: string, action = 'manage') {
  const session = await accessSessionServer((state) => state.session);
  if (!session || session.expiresAt <= Date.now())
    return HttpResponse.json({ code: 'UNAUTHORIZED', message: '请先登录' }, { status: 401 });
  if (request.headers.get('X-Auth-Context') !== session.authContext)
    return HttpResponse.json(
      { code: 'AUTH_CONTEXT_MISMATCH', message: '会话已变化' },
      { status: 409 },
    );
  if (
    session.mustChangePassword ||
    (subject &&
      !session.user.isSuperAdmin &&
      !session.user.permissions.some(
        (p) => (p.action === 'manage' || p.action === action) && p.subject === subject,
      ))
  )
    return HttpResponse.json({ code: 'FORBIDDEN', message: '权限不足' }, { status: 403 });
  return session.user;
}
// AI modified: validate the request and resolve its user from a single session snapshot.
export async function mockAccess(request: Request, subject?: string, action = 'manage') {
  const user = await checkMockSession(request, subject, action);
  return user instanceof Response ? user : undefined;
}
// AI modified: exercise the same rolling-upgrade contract as the real settings endpoints.
const legacySite = { watermarkEnabled: undefined, watermarkText: undefined };
function settingsResponse(request: Request, settings: SystemSettings) {
  if (new URL(request.url).searchParams.get('include') === 'watermark')
    return HttpResponse.json({ data: { settings, defaults } });
  return HttpResponse.json({
    data: {
      settings: { ...settings, site: { ...settings.site, ...legacySite } },
      defaults: { ...defaults, site: { ...defaults.site, ...legacySite } },
    },
  });
}
export const settingsHandlers = [
  http.get('/api/settings/public', ({ request }) => {
    const { site, upload } = readMockSettings();
    return HttpResponse.json({
      data: {
        ...site,
        ...(new URL(request.url).searchParams.get('include') === 'watermark' ? {} : legacySite),
        upload,
      },
    });
  }),
  http.get(
    '/api/settings',
    async ({ request }) =>
      (await mockAccess(request, 'Setting')) ?? settingsResponse(request, readMockSettings()),
  ),
  http.put('/api/settings', ({ request }) => saveSettings(request, false)),
  http.patch('/api/settings', ({ request }) => saveSettings(request, true)),
];

async function saveSettings(request: Request, partial: boolean) {
  const denied = await mockAccess(request, 'Setting');
  if (denied) return denied;
  const body: unknown = await request.json();
  const invalid = () =>
    HttpResponse.json({ code: 'VALIDATION_FAILED', message: '参数无效' }, { status: 400 });
  // AI modified: serialize the read and write across demo tabs, just like the database transaction.
  const settings = await accessSessionServer(() => {
    const current = readMockSettings();
    let candidate = body;
    if (partial) {
      const changes = settingsChangesSchema.safeParse(body);
      if (
        !changes.success ||
        !Object.keys(changes.data).length ||
        Object.values(changes.data).some((fields) => !Object.keys(fields).length)
      )
        return null;
      candidate = {
        site: { ...current.site, ...changes.data.site },
        security: { ...current.security, ...changes.data.security },
        upload: { ...current.upload, ...changes.data.upload },
      };
    }
    const input = settingsSchema.safeParse(candidate);
    if (
      !input.success ||
      input.data.upload.maxFileSizeMb > defaults.upload.maxFileSizeMb ||
      input.data.upload.allowedMimeTypes.some(
        (mime) => !defaults.upload.allowedMimeTypes.includes(mime),
      )
    )
      return null;
    const saved = { ...input.data, site: { ...current.site, ...input.data.site } };
    localStorage.setItem(storageKey, JSON.stringify(saved));
    return saved;
  });
  return settings ? settingsResponse(request, settings) : invalid();
}
