import { AbilityBuilder, createMongoAbility, type MongoAbility } from '@casl/ability';
import type { AccountSession } from '../api/auth/contracts';

export const APP_ACTIONS = ['manage', 'read', 'create', 'update', 'delete'] as const;
export type AppAction = (typeof APP_ACTIONS)[number];

export const APP_SUBJECTS = [
  'all',
  'Components',
  'User',
  'Role',
  'Session',
  'AuditLog',
  'Dict',
  'Announcement',
  'File',
  'Department',
  'Setting',
  'Ai',
] as const;
export type AppSubject = (typeof APP_SUBJECTS)[number];

export type AppAbility = MongoAbility<[AppAction, AppSubject]>;

const ACTION_SET = new Set<string>(APP_ACTIONS);
const SUBJECT_SET = new Set<string>(APP_SUBJECTS);

export function createAppAbility(account: AccountSession | null): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);
  if (!account) return build();
  if (account.user.isSuperAdmin) {
    can('manage', 'all');
  } else {
    for (const grant of account.user.permissions) {
      if (ACTION_SET.has(grant.action) && SUBJECT_SET.has(grant.subject)) {
        can(grant.action as AppAction, grant.subject as AppSubject);
      }
    }
  }
  return build();
}
