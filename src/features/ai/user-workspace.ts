import type { InjectionKey, ShallowRef } from 'vue';

export interface UserDraft {
  username: string;
  displayName: string;
  roleId: string;
}
export interface UserFilter {
  keyword: string;
  roleId: string | null;
  enabledOnly: boolean;
}
// AI modified: scope UI handoffs to this workspace. Never put draft names or credentials in the URL.
export type UserRequest =
  | { kind: 'draft'; draft: UserDraft }
  | { kind: 'filter'; search: UserFilter };
export const userRequestKey: InjectionKey<ShallowRef<UserRequest | undefined>> =
  Symbol('user-request');
