import type { DepartmentRecord } from '../../api/departments/contracts';
import type { AuditLogRecord } from '../../api/audit-logs/contracts';
import type { RoleRecord } from '../../api/roles/contracts';
import type { AdminUser } from '../../api/users/contracts';
import type { AdminSession } from '../../api/sessions/contracts';
import type { AccountSession } from '../../api/auth/contracts';
export type AuthScenario =
  | 'normal'
  | 'restore-failure'
  | 'login-failure'
  | 'logout-failure'
  | 'logout-unknown'
  | 'slow-restore';
export interface DemoPassword {
  salt: string;
  digest: string;
  expiresAt?: number;
}
export interface MockSessionState {
  recoveryAttempts?: number[];
  factors?: Record<string, { secret?: string; recoveryHash?: string; lastStep: number }>;
  loginEvents?: AuditLogRecord[];
  passwords?: Record<string, DemoPassword>;
  directory?: { roles: RoleRecord[]; users: AdminUser[]; departments?: DepartmentRecord[] };
  otherDevices?: AdminSession[];
  session: AccountSession | null;
  sessionPolicy?: {
    idleMs: number;
    absoluteExpiresAt: number;
    id?: string;
    startedAt?: number;
    remember?: boolean;
  };
  scenario: AuthScenario;
}
let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('gvueter-auth-mock-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('server');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}
// AI modified: dev-only atomic storage models a shared server session across refreshes and tabs.
// Demo password verifiers and sessions are local to the simulated server.
export async function accessSessionServer<T>(visit: (state: MockSessionState) => T): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('server', 'readwrite');
    const store = transaction.objectStore('server');
    const read = store.get('state');
    let answer: T;
    read.onsuccess = () => {
      try {
        const state: MockSessionState = read.result ?? { session: null, scenario: 'normal' };
        answer = visit(state);
        store.put(state, 'state');
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => resolve(answer);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(new Error('模拟会话事务中止'));
  });
}
