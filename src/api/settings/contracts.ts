import type { PublicSiteSettings } from '@/types/system-settings';
import { z } from 'zod';
export const siteSchema = z.strictObject({
  siteName: z.string().trim().min(1).max(64),
  siteEdition: z.string().max(24),
  siteDescription: z.string().max(240),
  logoUrl: z
    .string()
    .max(44_000)
    .refine(
      (url) =>
        /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url) ||
        !url ||
        (url.length <= 512 && !/[\\\s]/.test(url) && /^(?:\/(?!\/)|https:\/\/)/i.test(url)),
    ),
  footerText: z.string().max(160),
  // AI modified: an older server omits these fields and rejects them on writes.
  watermarkEnabled: z.boolean().optional(),
  watermarkText: z.string().trim().max(64).optional(),
}) satisfies z.ZodType<PublicSiteSettings>;
const uploadPolicySchema = z.strictObject({
  maxFileSizeMb: z.number().positive().max(100),
  allowedMimeTypes: z.array(z.string()).min(1),
});
// AI modified: branding and upload limits are public while security policy stays private.
export const publicSettingsSchema = siteSchema.extend({ upload: uploadPolicySchema });
export const settingsSchema = z.strictObject({
  site: siteSchema,
  security: z.strictObject({
    sessionIdleTimeoutMinutes: z.int().min(5).max(1440),
    rememberMeDays: z.int().min(1).max(90),
    passwordMinLength: z.int().min(8).max(64),
    maxLoginFailures: z.int().min(1).max(50),
  }),
  upload: uploadPolicySchema,
});
// AI modified: editors send only fields changed from their last saved snapshot.
export const settingsChangesSchema = z.strictObject({
  site: siteSchema.partial().optional(),
  security: settingsSchema.shape.security.partial().optional(),
  upload: uploadPolicySchema.partial().optional(),
});
export type SettingsChanges = z.infer<typeof settingsChangesSchema>;
export const settingsResponseSchema = z.object({
  settings: settingsSchema,
  defaults: settingsSchema,
});
export type SystemSettings = z.infer<typeof settingsSchema>;
export type { PublicSiteSettings };
