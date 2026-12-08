import { dataScopeSchema } from '../shared/data-scope.js';
import { z } from 'zod';

export const permissionGrantSchema = z.object({
  action: z.string().min(1),
  subject: z.string().min(1),
});
export type PermissionGrant = z.infer<typeof permissionGrantSchema>;

// AI modified: the UI consumes a replaceable session contract aligned with gnester-lite, not Mock internals.
export const sessionSchema = z.object({
  authContext: z.string().min(1),
  expiresAt: z.number().finite(),
  mustChangePassword: z.boolean().default(false),
  user: z.object({
    id: z.string().min(1),
    username: z.string().min(1),
    displayName: z.string().min(1),
    email: z.string().nullable().default(null),
    avatarUrl: z.string().nullish(),
    departmentId: z.string().nullish(),
    departmentName: z.string().nullish(),
    dataScope: dataScopeSchema.optional(),
    customDeptIds: z.array(z.string()).optional(),
    roleId: z.string().min(1).default('role-preview'),
    roleCode: z.string().min(1).default('member'),
    roleName: z.string().min(1),
    // Older payloads without an explicit grant must use ordinary account permissions.
    isSuperAdmin: z.boolean().default(false),
    permissions: z.array(permissionGrantSchema).default([]),
  }),
});
export type AccountSession = z.infer<typeof sessionSchema>;

export const accountFactorsSchema = z.object({
  enabled: z.boolean(),
  hasRecoveryCode: z.boolean(),
  canEnroll: z.boolean(),
});
export const factorChangeSchema = accountFactorsSchema.omit({ canEnroll: true }).extend({
  recoveryCode: z.string().optional(),
});
export const recoveredAccountSchema = z.object({ recovered: z.literal(true) });
export type AuthenticatorChange = { action: 'enable'; secret: string } | { action: 'disable' };

export interface LoginCredentials {
  otpCode?: string;
  username: string;
  password: string;
  remember: boolean;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfileInput {
  displayName: string;
  email: string | null;
  avatarUrl?: string | null;
}

export const authSessionSummarySchema = z.object({
  id: z.string().min(1),
  remember: z.boolean(),
  current: z.boolean(),
  userAgent: z.string(),
  ipAddress: z.string(),
  lastActiveAt: z.string(),
  idleExpiresAt: z.string(),
  absoluteExpiresAt: z.string(),
  createdAt: z.string(),
});

export type AuthSessionSummary = z.infer<typeof authSessionSummarySchema>;

export const authSessionListSchema = z.object({
  records: z.array(authSessionSummarySchema),
  total: z.number().int().nonnegative(),
});

export type AuthSessionList = z.infer<typeof authSessionListSchema>;

export interface SessionGateway {
  restore(signal: AbortSignal): Promise<AccountSession | null>;
  login(credentials: LoginCredentials, signal: AbortSignal): Promise<AccountSession>;
  logout(authContext: string, signal: AbortSignal): Promise<void>;
  changePassword?(
    authContext: string,
    input: ChangePasswordInput,
    signal?: AbortSignal,
  ): Promise<AccountSession>;
  updateProfile?(
    authContext: string,
    input: UpdateProfileInput,
    signal?: AbortSignal,
  ): Promise<AccountSession>;
}

// AI modified: only explicit verification may release a local screen lock.
export const verifiedPasswordSchema = z.object({ verified: z.literal(true) });
