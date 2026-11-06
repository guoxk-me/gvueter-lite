import { z } from 'zod';

// AI modified: the UI consumes a replaceable session contract, not Mock storage or credentials.
export const sessionSchema = z.object({
  authContext: z.string().min(1),
  expiresAt: z.number().finite(),
  user: z.object({
    id: z.string().min(1),
    username: z.string().min(1),
    displayName: z.string().min(1),
    roleName: z.string().min(1),
  }),
});
export type AccountSession = z.infer<typeof sessionSchema>;
export interface LoginCredentials {
  username: string;
  password: string;
  remember: boolean;
}
export interface SessionGateway {
  restore(signal: AbortSignal): Promise<AccountSession | null>;
  login(credentials: LoginCredentials, signal: AbortSignal): Promise<AccountSession>;
  logout(authContext: string, signal: AbortSignal): Promise<void>;
}
